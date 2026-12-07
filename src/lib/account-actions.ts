"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormState } from "./actions";
import { clientIp, endSession, hashPassword, isEmail, normalizeEmail, startSession } from "./auth";
import { db } from "./data";
import { rateLimit } from "./rate-limit";
import { requireOwner, text, transaction } from "./server-utils";
import { consumeEmailToken, sendPasswordResetEmail, sendVerificationEmail } from "./tokens";

export async function resendVerificationAction(): Promise<FormState> {
  const owner = await requireOwner();
  if (owner.email_verified_at) return { saved: true, message: "Your email is already confirmed. Pawsome!" };
  if (!owner.email) return { error: "Add an email address first." };
  if (!rateLimit(`verify-email:owner:${owner.id}`, 3, 60 * 60)) return { error: "We've sent a few already. Check your spam folder, or try again in an hour." };
  sendVerificationEmail({ id: owner.id, name: owner.name, email: owner.email });
  return { saved: true, message: "Sent! Check your inbox for the link." };
}

/** Always gives the same answer, so it can't be used to find out who has an account. */
export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const email = normalizeEmail(text(form, "email", 254));
  const done: FormState = { saved: true, message: "If there's an account for that email, we've sent a reset link. It works for 1 hour.", values: { email } };
  if (!isEmail(email)) return { error: "That email address doesn't look right.", values: { email } };
  if (!rateLimit(`reset:ip:${await clientIp()}`, 10, 60 * 60)) return done;
  if (!rateLimit(`reset:email:${email}`, 3, 60 * 60)) return done;
  const owner = db().prepare("SELECT id, name, email FROM owners WHERE email = ? AND suspended_at IS NULL").get(email) as
    | { id: number; name: string; email: string }
    | undefined;
  if (owner) sendPasswordResetEmail(owner);
  return done;
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const token = text(form, "token", 100);
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };
  if (password.length > 128) return { error: "That password is too long (128 characters max)." };
  const hash = await hashPassword(password);

  const ownerId = transaction(() => {
    const id = consumeEmailToken(token, "reset");
    if (id === null) return null;
    const conn = db();
    // Clicking the emailed link also proves they own the address.
    conn.prepare("UPDATE owners SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?").run(hash, id);
    // Sign out everywhere: whoever knew the old password is out.
    conn.prepare("DELETE FROM sessions WHERE owner_id = ?").run(id);
    return id;
  });
  if (ownerId === null) return { error: "This reset link has expired or was already used. Ask for a new one." };

  await endSession();
  await startSession(ownerId);
  revalidatePath("/", "layout");
  redirect("/me?reset=1");
}

export async function updateNotificationsAction(_: FormState, form: FormData): Promise<FormState> {
  const owner = await requireOwner();
  db()
    .prepare("UPDATE owners SET email_notifications = ? WHERE id = ?")
    .run(form.get("email_notifications") === "on" ? 1 : 0, owner.id);
  revalidatePath("/me");
  return { saved: true, message: "Saved!" };
}
