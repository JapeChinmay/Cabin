"use client";

import { useActionState, useEffect, useState } from "react";
import { closeLostAlertAction, markLostCatFoundAction, reopenLostAlertAction } from "@/lib/lost-actions";
import { FOUND_VIA_LABELS, POST_MAX, postLength } from "@/lib/posts";
import type { FormState, FoundVia } from "@/types";
import { Dialog } from "../Dialog";
import { CharCounter } from "../posts/PostComposer";

type Person = { owner_id: number; name: string; sightings: number };

function FormError({ state }: { state: FormState }) {
  if (!state.error) return null;
  return (
    <p role="alert" className="animate-pop rounded-2xl bg-caution-soft px-3 py-2 text-sm font-semibold text-caution">
      {state.error}
    </p>
  );
}

/** Closes the surrounding dialog once the action has saved. */
function useCloseOnSave(state: FormState, close: () => void) {
  useEffect(() => {
    if (state.saved) close();
  }, [state, close]);
}

/** "Mango is home!": how they were found, a note for the timeline, and thanks for the people who helped. */
export function FoundDialog({ lostId, catName, people }: { lostId: number; catName: string; people: Person[] }) {
  return (
    <Dialog
      trigger={<>🎉 {catName} is home!</>}
      triggerClassName="btn-good w-full py-3 text-base"
      title={`Welcome home, ${catName}!`}
      description="This closes the alert, removes your phone number from it, and tells everyone who helped."
    >
      {(close) => <FoundForm lostId={lostId} catName={catName} people={people} close={close} />}
    </Dialog>
  );
}

function FoundForm({ lostId, catName, people, close }: { lostId: number; catName: string; people: Person[]; close: () => void }) {
  const [state, action, pending] = useActionState(markLostCatFoundAction.bind(null, lostId), {} as FormState);
  const [note, setNote] = useState(state.values?.note ?? "");
  useCloseOnSave(state, close);
  const over = postLength(note) > POST_MAX;
  return (
    <form action={action} className="space-y-6">
      <fieldset>
        <legend className="label">How did you find {catName}? <span className="font-normal text-muted">(optional)</span></legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(FOUND_VIA_LABELS) as FoundVia[]).map((key) => (
            <label key={key} className="pill">
              <input type="radio" name="found_via" value={key} defaultChecked={state.values?.found_via === key} className="sr-only" />
              {FOUND_VIA_LABELS[key]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="found-note" className="label">
          Share the good news <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="relative">
          <textarea
            id="found-note"
            name="note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={over || undefined}
            placeholder={`${catName} was hiding in the neighbour's shed. Thank you all! 💛`}
            className="input resize-none pb-10"
          />
          <span className="absolute bottom-2.5 right-3">
            <CharCounter used={postLength(note)} />
          </span>
        </div>
        <p className="mt-1.5 text-xs text-muted">Posted at the top of the alert for everyone who was looking.</p>
      </div>

      {people.length > 0 && (
        <fieldset>
          <legend className="label">Say thank you <span className="font-normal text-muted">(optional)</span></legend>
          <p className="text-xs text-muted">They&apos;ll get a thank-you email and credit on their profile.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {people.map((p) => (
              <label key={p.owner_id} className="pill pl-1.5">
                <input type="checkbox" name="thanked" value={p.owner_id} defaultChecked={p.sightings > 0} className="sr-only" />
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-lavender text-[11px] font-bold text-white">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                {p.name}
                {p.sightings > 0 && <span title="Posted a sighting">👀</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <FormError state={state} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={close} className="btn-quiet">
          Not yet
        </button>
        <button className="btn-good" disabled={pending || over}>
          {pending ? "Saving…" : `Mark ${catName} as found`}
        </button>
      </div>
    </form>
  );
}

/** Closing for any other reason. The reason is private; the timeline only shows that it closed. */
export function CloseAlertDialog({ lostId, catName }: { lostId: number; catName: string }) {
  return (
    <Dialog
      trigger="Close the alert for another reason"
      triggerClassName="w-full rounded-full py-1.5 text-xs font-semibold text-muted transition hover:text-ink"
      title="Close this alert?"
      description={`New posts about ${catName} stop, and your phone number is removed. You can reopen it within a week.`}
    >
      {(close) => <CloseForm lostId={lostId} close={close} />}
    </Dialog>
  );
}

function CloseForm({ lostId, close }: { lostId: number; close: () => void }) {
  const [state, action, pending] = useActionState(closeLostAlertAction.bind(null, lostId), {} as FormState);
  useCloseOnSave(state, close);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label htmlFor="close-reason" className="label">
          Why are you closing it? <span className="font-normal text-muted">(optional, only you see this)</span>
        </label>
        <textarea id="close-reason" name="reason" rows={2} maxLength={280} className="input resize-none" />
      </div>
      <FormError state={state} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={close} className="btn-quiet">
          Keep it open
        </button>
        <button className="btn" disabled={pending}>
          {pending ? "Closing…" : "Close the alert"}
        </button>
      </div>
    </form>
  );
}

export function ReopenForm({ lostId, catName }: { lostId: number; catName: string }) {
  const [state, action, pending] = useActionState(reopenLostAlertAction.bind(null, lostId), {} as FormState);
  return (
    <form action={action} className="space-y-2">
      <FormError state={state} />
      <button className="btn-ghost w-full" disabled={pending}>
        {pending ? "Reopening…" : `${catName} is missing again`}
      </button>
    </form>
  );
}
