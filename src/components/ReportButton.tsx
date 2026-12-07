"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/actions";
import { reportAction } from "@/lib/safety-actions";
import { REPORT_REASONS, type ReportTarget } from "@/lib/safety";

/** A small "Report" link that opens a short form. Reports are private. */
export function ReportButton({
  targetType,
  targetId,
  label = "Report",
  startOpen = false,
}: {
  targetType: ReportTarget;
  targetId: number;
  label?: string;
  /** Show the form straight away (e.g. when picked from a menu). */
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [state, action, pending] = useActionState(reportAction, {} as FormState);
  if (state.saved) {
    return (
      <p role="status" className="text-xs font-semibold text-good">
        {state.message}
      </p>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-muted hover:text-caution">
        🚩 {label}
      </button>
    );
  }
  return (
    <form action={action} className="card w-full max-w-md space-y-3 p-4 text-left">
      <input type="hidden" name="target_type" value={targetType} />
      <input type="hidden" name="target_id" value={targetId} />
      <p className="font-display font-bold">What&apos;s wrong?</p>
      <fieldset className="space-y-1.5 text-sm">
        <legend className="sr-only">Reason</legend>
        {Object.entries(REPORT_REASONS).map(([value, text]) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" name="reason" value={value} required className="accent-[var(--color-primary)]" />
            {text}
          </label>
        ))}
      </fieldset>
      <label className="label" htmlFor={`report-details-${targetType}-${targetId}`}>
        Anything moderators should know? (optional)
      </label>
      <textarea className="input" id={`report-details-${targetType}-${targetId}`} name="details" rows={3} maxLength={1000} />
      <p className="text-xs text-muted">
        Only Cabin&apos;s moderators see this. If someone is in danger, contact local emergency services first.
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-caution">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button className="btn py-1.5 text-sm" disabled={pending}>
          {pending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost py-1.5 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
