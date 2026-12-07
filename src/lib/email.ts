/**
 * Email, sent through an outbox.
 *
 * queueEmail() only writes a row to the `jobs` table, so it can happen in the same
 * transaction as the change that caused it: if the change rolls back, so does the email.
 * The background worker (src/lib/worker.ts) delivers queued mail, retrying with backoff.
 *
 * Delivery:
 * - SMTP_URL set (e.g. smtps://user:pass@smtp.example.com:465): sent with Nodemailer.
 * - Development without SMTP_URL: printed to the terminal and shown at /dev/mailbox.
 * - Production without SMTP_URL: delivery fails loudly and the job is retried.
 *
 * No Next.js imports, so the worker can use it.
 */
import type { DatabaseSync } from "node:sqlite";

export type Email = { to: string; subject: string; text: string; html: string };

export function appUrl(path = "/") {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Builds a plain, friendly email. All user-written text is escaped for the HTML version,
 * and links only ever point at our own APP_URL.
 */
export function composeEmail(opts: {
  to: string;
  subject: string;
  greeting?: string;
  lines: string[];
  action?: { label: string; path: string };
  footer?: "notifications" | "security";
}): Email {
  const link = opts.action ? appUrl(opts.action.path) : null;
  const footer =
    opts.footer === "security"
      ? "If this wasn't you, you can ignore this email."
      : `You're getting this because of your Cabin email settings. Change them at ${appUrl("/me#notifications")}`;
  const text = [opts.greeting ?? "Hi there,", "", ...opts.lines, ...(link ? ["", `${opts.action!.label}: ${link}`] : []), "", "— Cabin 🐾", "", footer].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#fffaf5;font-family:Arial,Helvetica,sans-serif;color:#2a2342">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:22px;font-weight:bold;margin:0 0 20px">🐾 Cabin</p>
<p style="margin:0 0 14px">${escapeHtml(opts.greeting ?? "Hi there,")}</p>
${opts.lines.map((l) => `<p style="margin:0 0 14px;line-height:1.5">${escapeHtml(l)}</p>`).join("\n")}
${link ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#ff6f4f;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold;display:inline-block">${escapeHtml(opts.action!.label)}</a></p>` : ""}
<p style="margin:28px 0 0;font-size:12px;color:#6d6685">${escapeHtml(footer)}</p>
</div></body></html>`;
  return { to: opts.to, subject: opts.subject, text, html };
}

export function queueEmail(db: DatabaseSync, email: Email, delaySeconds = 0) {
  db.prepare("INSERT INTO jobs (kind, payload, run_at) VALUES ('email', ?, datetime('now', ?))").run(
    JSON.stringify(email),
    `+${Math.max(0, Math.floor(delaySeconds))} seconds`,
  );
}

type Transport = { sendMail: (m: Email & { from: string }) => Promise<unknown> };
let transport: Promise<Transport | null> | null = null;

async function getTransport(): Promise<Transport | null> {
  if (!process.env.SMTP_URL) return null;
  const { createTransport } = await import("nodemailer");
  return createTransport(process.env.SMTP_URL) as unknown as Transport;
}

/** Sends one email now. Throws if it can't, so the worker can retry. */
export async function deliverEmail(email: Email) {
  transport ??= getTransport();
  const t = await transport;
  if (!t) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_URL is not set, so email can't be sent.");
    console.log(`\n📧 [dev email] to ${email.to}: ${email.subject}\n${email.text}\n`);
    return;
  }
  await t.sendMail({ ...email, from: process.env.EMAIL_FROM || "Cabin <no-reply@localhost>" });
}
