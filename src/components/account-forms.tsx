"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { forgotPasswordAction, resendVerificationAction, resetPasswordAction, updateNotificationsAction } from "@/lib/account-actions";
import type { FormState } from "@/lib/actions";

function Notes({ state, pending }: { state: FormState; pending: boolean }) {
  return (
    <>
      {state.error && (
        <p role="alert" className="rounded-2xl border border-caution/40 bg-caution/10 px-3 py-2 text-sm text-caution">
          {state.error}
        </p>
      )}
      {state.saved && !pending && (
        <p role="status" className="animate-pop rounded-2xl bg-good-soft px-3 py-2 text-sm font-semibold text-good">
          {state.message}
        </p>
      )}
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, {} as FormState);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="email" defaultValue={state.values?.email} key={state.values?.email} />
      </div>
      <Notes state={state} pending={pending} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <p className="text-center text-sm text-muted">
        Remembered it? <Link href="/signin" className="link">Sign in</Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, {} as FormState);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="email" name="username" autoComplete="username" hidden readOnly />
      <div>
        <div className="flex items-baseline justify-between">
          <label className="label" htmlFor="password">New password</label>
          <button type="button" onClick={() => setShow((s) => !s)} className="text-xs font-semibold text-muted hover:text-primary">
            {show ? "Hide" : "Show"}
          </button>
        </div>
        <input className="input" id="password" name="password" type={show ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" />
        <p className="mt-1 text-xs text-muted">At least 8 characters. You&apos;ll be signed out everywhere else.</p>
      </div>
      <Notes state={state} pending={pending} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}

export function ResendVerificationButton() {
  const [state, action, pending] = useActionState(resendVerificationAction, {} as FormState);
  return (
    <form action={action} className="space-y-2">
      <button className="btn py-1.5 text-sm" disabled={pending}>
        {pending ? "Sending…" : "Send the link again"}
      </button>
      <Notes state={state} pending={pending} />
    </form>
  );
}

export function NotificationsForm({ emailNotifications }: { emailNotifications: boolean }) {
  const [state, action, pending] = useActionState(updateNotificationsAction, {} as FormState);
  return (
    <form action={action} className="space-y-3">
      <label className="flex items-start gap-3 rounded-2xl bg-primary-soft/60 p-3 text-sm">
        <input type="checkbox" name="email_notifications" defaultChecked={emailNotifications} className="mt-1 accent-[var(--color-primary)]" />
        <span>
          <strong>Meetup emails.</strong> Reminders the day before, changes and cancellations, host updates, waitlist spots
          and the after-meetup check-in. Account and security emails are always sent.
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state.saved && !pending && <span className="chip animate-pop">{state.message}</span>}
      </div>
    </form>
  );
}
