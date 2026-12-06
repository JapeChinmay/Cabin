"use client";

import { useActionState } from "react";
import {
  addCatAction,
  createMeetupAction,
  joinAction,
  rsvpAction,
  type FormState,
} from "@/lib/actions";
import { TEMPERAMENT_EMOJI } from "@/lib/format";

function ErrorNote({ state }: { state: FormState }) {
  if (!state.error) return null;
  return (
    <p role="alert" className="rounded-xl bg-ember/10 px-3 py-2 text-sm text-ember-dark">
      {state.error}
    </p>
  );
}

export function JoinForm() {
  const [state, action, pending] = useActionState(joinAction, {});
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="name">Your name</label>
        <input className="input" id="name" name="name" required maxLength={60} />
      </div>
      <div>
        <label className="label" htmlFor="city">City</label>
        <input className="input" id="city" name="city" required maxLength={60} placeholder="e.g. Pune" />
      </div>
      <div>
        <label className="label" htmlFor="bio">A little about you (optional)</label>
        <textarea className="input" id="bio" name="bio" rows={3} maxLength={500} />
      </div>
      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Joining…" : "Join and add my cat"}
      </button>
    </form>
  );
}

export function CatForm({ temperaments }: { temperaments: readonly string[] }) {
  const [state, action, pending] = useActionState(addCatAction, {});
  return (
    <form action={action} className="card space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Cat&apos;s name</label>
          <input className="input" id="name" name="name" required maxLength={40} />
        </div>
        <div>
          <label className="label" htmlFor="breed">Breed (optional)</label>
          <input className="input" id="breed" name="breed" maxLength={60} placeholder="Indie, Persian, Maine Coon…" />
        </div>
        <div>
          <label className="label" htmlFor="age_years">Age in years (optional)</label>
          <input className="input" id="age_years" name="age_years" type="number" min={0} max={30} />
        </div>
      </div>
      <fieldset>
        <legend className="label">Temperament</legend>
        <div className="flex flex-wrap gap-2">
          {temperaments.map((t, i) => (
            <label key={t} className="cursor-pointer">
              <input type="radio" name="temperament" value={t} defaultChecked={i === 0} className="peer sr-only" />
              <span className="inline-flex items-center gap-1 rounded-full border border-bark/20 px-3 py-1.5 text-sm capitalize peer-checked:border-ember peer-checked:bg-ember/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ember/30">
                {TEMPERAMENT_EMOJI[t]} {t}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="notes">Notes for other owners (optional)</label>
        <textarea
          className="input"
          id="notes"
          name="notes"
          rows={3}
          maxLength={500}
          placeholder="Vaccinated, loves feather toys, nervous around dogs…"
        />
      </div>
      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Saving…" : "Add cat"}
      </button>
    </form>
  );
}

export function MeetupForm({ defaultCity, minStart }: { defaultCity: string; minStart: string }) {
  const [state, action, pending] = useActionState(createMeetupAction, {});
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input className="input" id="title" name="title" required maxLength={80} placeholder="Sunday sunbeam social" />
      </div>
      <div>
        <label className="label" htmlFor="description">What&apos;s the plan?</label>
        <textarea className="input" id="description" name="description" rows={4} maxLength={1000} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="venue">Venue</label>
          <input className="input" id="venue" name="venue" required maxLength={120} placeholder="Cat café, park, home…" />
        </div>
        <div>
          <label className="label" htmlFor="city">City</label>
          <input className="input" id="city" name="city" required maxLength={60} defaultValue={defaultCity} />
        </div>
        <div>
          <label className="label" htmlFor="starts_at">Starts</label>
          <input className="input" id="starts_at" name="starts_at" type="datetime-local" required min={minStart} />
        </div>
        <div>
          <label className="label" htmlFor="max_cats">Max cats</label>
          <input className="input" id="max_cats" name="max_cats" type="number" min={2} max={50} defaultValue={6} />
        </div>
      </div>
      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Creating…" : "Create meetup"}
      </button>
    </form>
  );
}

export function RsvpForm({
  meetupId,
  cats,
  going,
}: {
  meetupId: number;
  cats: { id: number; name: string }[];
  going: number[];
}) {
  const [state, action, pending] = useActionState(rsvpAction.bind(null, meetupId), {});
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm font-medium">Which cats are coming?</p>
      <div className="flex flex-wrap gap-2">
        {cats.map((cat) => (
          <label key={cat.id} className="cursor-pointer">
            <input
              type="checkbox"
              name="cat_id"
              value={cat.id}
              defaultChecked={going.includes(cat.id)}
              className="peer sr-only"
            />
            <span className="inline-flex rounded-full border border-bark/20 px-3 py-1.5 text-sm peer-checked:border-ember peer-checked:bg-ember/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ember/30">
              🐱 {cat.name}
            </span>
          </label>
        ))}
      </div>
      <ErrorNote state={state} />
      <button className="btn" disabled={pending}>
        {pending ? "Saving…" : going.length ? "Update RSVP" : "RSVP"}
      </button>
    </form>
  );
}
