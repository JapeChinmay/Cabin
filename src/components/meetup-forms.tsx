"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/actions";
import type { Checkin, Mood } from "@/lib/data";
import { cancelMeetupAction, checkinAction, joinWaitlistAction, postAnnouncementAction } from "@/lib/meetup-actions";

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

/** Shown when a meetup is full: pick cats to queue for the next free spot. */
export function WaitlistForm({ meetupId, cats }: { meetupId: number; cats: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(joinWaitlistAction.bind(null, meetupId), {} as FormState);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm font-medium">Join the waitlist with:</p>
      <div className="flex flex-wrap gap-2">
        {cats.map((cat) => (
          <label key={cat.id} className="cursor-pointer">
            <input type="checkbox" name="cat_id" value={cat.id} className="peer sr-only" />
            <span className="inline-flex rounded-2xl border border-line px-3 py-1.5 text-sm peer-checked:border-lavender peer-checked:bg-lavender-soft peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30">
              🐱 {cat.name}
            </span>
          </label>
        ))}
      </div>
      <Notes state={state} pending={pending} />
      <button className="btn-ghost" disabled={pending}>
        {pending ? "Joining…" : "⏳ Join waitlist"}
      </button>
      <p className="text-xs text-muted">When a spot opens, the next cat in line goes automatically and their owner gets an email.</p>
    </form>
  );
}

export function AnnouncementForm({ meetupId }: { meetupId: number }) {
  const [state, action, pending] = useActionState(postAnnouncementAction.bind(null, meetupId), {} as FormState);
  return (
    <form action={action} className="space-y-2">
      <label className="label" htmlFor="announcement">Post an update to everyone going</label>
      <textarea
        className="input"
        id="announcement"
        name="body"
        rows={2}
        maxLength={500}
        required
        placeholder="e.g. We're in the shady corner by the fountain 🌳"
      />
      <Notes state={state} pending={pending} />
      <button className="btn py-1.5 text-sm" disabled={pending}>
        {pending ? "Posting…" : "📣 Post and email"}
      </button>
    </form>
  );
}

export function CancelMeetupForm({ meetupId, inSeries }: { meetupId: number; inSeries: boolean }) {
  const [state, action, pending] = useActionState(cancelMeetupAction.bind(null, meetupId), {} as FormState);
  return (
    <form action={action} className="space-y-3">
      <label className="label" htmlFor="reason">Let everyone know why (optional)</label>
      <input className="input" id="reason" name="reason" maxLength={300} placeholder="e.g. Rain forecast, sorry!" />
      {inSeries && (
        <fieldset className="space-y-1 text-sm">
          <legend className="sr-only">What to cancel</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" value="one" defaultChecked className="accent-[var(--color-primary)]" /> Just this date
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" value="series" className="accent-[var(--color-primary)]" /> This and all later dates
          </label>
        </fieldset>
      )}
      <Notes state={state} pending={pending} />
      <button className="btn bg-caution hover:bg-caution/90" disabled={pending}>
        {pending ? "Cancelling…" : "Cancel meetup and email everyone"}
      </button>
    </form>
  );
}

const MOODS: { value: Mood; label: string }[] = [
  { value: "loved", label: "😻 Loved it" },
  { value: "okay", label: "😺 Was okay" },
  { value: "stressed", label: "😿 Stressed" },
];

/** Private after-meetup check-in: how did each cat do? */
export function CheckinForm({ meetupId, cats, previous }: { meetupId: number; cats: { id: number; name: string }[]; previous: Checkin[] }) {
  const [state, action, pending] = useActionState(checkinAction.bind(null, meetupId), {} as FormState);
  const prev = new Map(previous.map((p) => [p.cat_id, p]));
  return (
    <form action={action} className="space-y-4">
      {cats.map((cat) => (
        <fieldset key={cat.id} className="space-y-2">
          <legend className="font-semibold">How did {cat.name} do?</legend>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <label key={m.value} className="cursor-pointer">
                <input type="radio" name={`mood_${cat.id}`} value={m.value} defaultChecked={prev.get(cat.id)?.mood === m.value} className="peer sr-only" />
                <span className="inline-flex rounded-2xl border border-line px-3 py-1.5 text-sm peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30">
                  {m.label}
                </span>
              </label>
            ))}
          </div>
          <label className="sr-only" htmlFor={`note_${cat.id}`}>Note about {cat.name}</label>
          <input
            className="input"
            id={`note_${cat.id}`}
            name={`note_${cat.id}`}
            maxLength={300}
            placeholder="A note for yourself (optional): who they got on with, what helped…"
            defaultValue={prev.get(cat.id)?.note}
          />
        </fieldset>
      ))}
      <Notes state={state} pending={pending} />
      <button className="btn" disabled={pending}>
        {pending ? "Saving…" : "Save check-in"}
      </button>
      <p className="text-xs text-muted">Only you see your notes. The host only sees a count of moods, never names.</p>
    </form>
  );
}
