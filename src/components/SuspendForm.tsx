"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/actions";
import { suspendOwnerAction } from "@/lib/safety-actions";

export function SuspendForm({ ownerId, name }: { ownerId: number; name: string }) {
  const [state, action, pending] = useActionState(suspendOwnerAction.bind(null, ownerId), {} as FormState);
  if (state.saved) return <span className="chip-caution">Suspended</span>;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-semibold text-caution">Suspend {name}…</summary>
      <form action={action} className="mt-2 space-y-2 rounded-2xl border border-caution/40 p-3">
        <p className="text-xs text-muted">
          Signs them out, blocks sign-in, cancels meetups they host (attendees are emailed), removes their cats from upcoming
          meetups and closes their lost cat alerts.
        </p>
        <label className="label" htmlFor={`note-${ownerId}`}>Note for the log</label>
        <input className="input" id={`note-${ownerId}`} name="note" maxLength={300} required />
        {state.error && <p className="text-xs text-caution">{state.error}</p>}
        <button className="btn py-1 text-xs" disabled={pending}>
          {pending ? "Suspending…" : "Suspend account"}
        </button>
      </form>
    </details>
  );
}
