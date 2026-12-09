import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDevMailbox } from "@/lib/data";

export const metadata: Metadata = { title: "Dev mailbox", robots: { index: false } };

/**
 * Development only: shows the emails Cabin would have sent, so you can click verification and
 * reset links without setting up SMTP. Returns 404 in production.
 */
export default function DevMailboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Development only</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">📬 Dev mailbox</h1>
        <p className="mt-1 text-muted">
          The last 50 emails in the outbox. Set <code>SMTP_URL</code> to send real emails. This page is a 404 in production.
        </p>
      </div>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Mail />
      </Suspense>
    </div>
  );
}

async function Mail() {
  const mails = await getDevMailbox();
  if (mails.length === 0) return <p className="card p-6 text-muted">No emails yet.</p>;
  return (
    <div className="space-y-3">
      {mails.map((m) => (
        <details key={m.id} className="card p-5">
          <summary className="cursor-pointer">
            <span className="font-semibold">{m.email.subject}</span>
            <span className="text-sm text-muted">
              {" "}
              → {m.email.to} · {m.created_at} UTC · {m.done_at ? "delivered" : m.failed_at ? "failed" : "queued"}
            </span>
          </summary>
          <pre className="mt-3 whitespace-pre-wrap break-words rounded-2xl bg-line/40 p-4 font-mono text-xs">{linkify(m.email.text)}</pre>
          {m.last_error && <p className="mt-2 text-xs text-caution">{m.last_error}</p>}
        </details>
      ))}
    </div>
  );
}

/** Turns the app's own links into clickable ones. */
function linkify(text: string) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} className="link">
        {part}
      </a>
    ) : (
      part
    ),
  );
}
