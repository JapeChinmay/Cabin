"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  addCatAction,
  createMeetupAction,
  updateCatAction,
  rsvpAction,
  signInAction,
  signUpAction,
  updateProfileAction,
  type FormState,
} from "@/lib/actions";
import type { TraitKey } from "@/lib/db";
import { FELINE_FIVE_CITATION, TRAITS } from "@/lib/format";

function ErrorNote({ state }: { state: FormState }) {
  if (!state.error) return null;
  return (
    <p role="alert" className="rounded-2xl border border-caution/40 bg-caution/10 px-3 py-2 text-sm text-caution">
      {state.error}
    </p>
  );
}

function PasswordField({ autoComplete, hint }: { autoComplete: "new-password" | "current-password"; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label className="label" htmlFor="password">Password</label>
        <button type="button" onClick={() => setShow((s) => !s)} className="text-xs font-semibold text-muted hover:text-primary">
          {show ? "Hide" : "Show"}
        </button>
      </div>
      <input
        className="input"
        id="password"
        name="password"
        type={show ? "text" : "password"}
        required
        minLength={autoComplete === "new-password" ? 8 : undefined}
        maxLength={128}
        autoComplete={autoComplete}
      />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Your name</label>
          <input className="input" id="name" name="name" required maxLength={60} autoComplete="name" defaultValue={v.name} key={`n${v.name}`} />
        </div>
        <div>
          <label className="label" htmlFor="city">City</label>
          <input className="input" id="city" name="city" required maxLength={60} placeholder="e.g. Pune" autoComplete="address-level2" defaultValue={v.city} key={`c${v.city}`} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="email" defaultValue={v.email} key={`e${v.email}`} />
      </div>
      <PasswordField autoComplete="new-password" hint="At least 8 characters." />
      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted">
        Already have an account? <Link href="/signin" className="link">Sign in</Link>
      </p>
    </form>
  );
}

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="email" defaultValue={state.values?.email} key={state.values?.email} />
      </div>
      <PasswordField autoComplete="current-password" />
      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-muted">
        New to Cabin? <Link href="/join" className="link">Create an account</Link>
      </p>
    </form>
  );
}

export function ProfileForm({ name, city, bio }: { name: string; city: string; bio: string }) {
  const [state, action, pending] = useActionState(updateProfileAction, {});
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="p-name">Name</label>
          <input className="input" id="p-name" name="name" required maxLength={60} defaultValue={name} />
        </div>
        <div>
          <label className="label" htmlFor="p-city">City</label>
          <input className="input" id="p-city" name="city" required maxLength={60} defaultValue={city} placeholder="e.g. Pune" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="p-bio">About you (optional)</label>
        <textarea className="input" id="p-bio" name="bio" rows={2} maxLength={500} defaultValue={bio} />
      </div>
      <ErrorNote state={state} />
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>
          {pending ? "Saving…" : "Save profile"}
        </button>
        {state.saved && !pending && <span className="chip">Saved</span>}
      </div>
    </form>
  );
}
/** Form values as strings, keyed by input name. */
export type CatFormValues = Partial<Record<"name" | "breed" | "age_years" | "notes" | TraitKey, string>>;

/** Creates a cat, or edits one when `catId` and `initial` are given. */
export function CatForm({ catId, initial }: { catId?: number; initial?: CatFormValues }) {
  const [state, action, pending] = useActionState(
    catId ? updateCatAction.bind(null, catId) : addCatAction,
    {} as FormState,
  );
  // After a failed save, show what was typed; otherwise the saved values.
  const v: CatFormValues = state.values ?? initial ?? {};
  return (
    <form action={action} className="card animate-fade-up space-y-6 p-6 sm:p-8">
      <fieldset className="space-y-4">
        <legend className="mb-3 text-lg font-bold font-display">🐱 The basics</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="name">Name</label>
            <input className="input" id="name" name="name" required maxLength={40} defaultValue={v.name} />
          </div>
          <div>
            <label className="label" htmlFor="breed">Breed (optional)</label>
            <input className="input" id="breed" name="breed" maxLength={60} placeholder="Indie, Persian…" defaultValue={v.breed} />
          </div>
          <div>
            <label className="label" htmlFor="age_years">Age, years (optional)</label>
            <input className="input" id="age_years" name="age_years" type="number" min={0} max={30} defaultValue={v.age_years} />
          </div>
        </div>
      </fieldset>

      <fieldset className="rule space-y-4 pt-5">
        <legend className="mb-1 pt-5 text-lg font-bold font-display">✨ Personality <span className="text-sm font-normal text-muted">(optional)</span></legend>
        <p className="text-sm text-muted">
          How would you describe your cat on most days? Pick the box closest to their usual behaviour. Choose
          <strong> ?</strong> if you&apos;re not sure.
        </p>
        {TRAITS.map((t) => (
          <div key={t.key} role="radiogroup" aria-labelledby={`${t.key}-label`} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span id={`${t.key}-label`} className="font-display text-base font-semibold">
                {t.name}
              </span>
              <span className="text-xs text-muted">{t.describes}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 text-right font-mono text-[11px] text-muted">{t.low}</span>
              <div className="flex flex-1 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="flex-1 cursor-pointer">
                    <input
                      type="radio"
                      name={t.key}
                      value={n}
                      defaultChecked={v[t.key] === String(n)}
                      className="peer sr-only"
                      aria-label={`${t.name} ${n} of 5`}
                    />
                    <span className="block h-8 rounded-2xl border border-line bg-surface text-center font-mono text-xs leading-8 text-muted transition peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 hover:bg-primary/10">
                      {n}
                    </span>
                  </label>
                ))}
                <label className="cursor-pointer" title="Not sure">
                  <input
                    type="radio"
                    name={t.key}
                    value=""
                    defaultChecked={!v[t.key]}
                    className="peer sr-only"
                    aria-label={`${t.name}: not sure`}
                  />
                  <span className="block h-8 rounded-2xl border border-dashed border-line px-2 text-center text-xs leading-8 text-muted transition peer-checked:border-ink/30 peer-checked:bg-line peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">
                    ?
                  </span>
                </label>
              </div>
              <span className="w-24 font-mono text-[11px] text-muted">{t.high}</span>
            </div>
          </div>
        ))}
        <p className="font-mono text-[10px] text-muted">
          Based on the Feline Five model:{" "}
          <a href={FELINE_FIVE_CITATION.href} target="_blank" rel="noreferrer" className="link">
            {FELINE_FIVE_CITATION.text}
          </a>
        </p>
      </fieldset>

      <fieldset className="rule pt-5">
        <legend className="mb-2 pt-5 text-lg font-bold font-display">💬 Anything else?</legend>
        <label className="sr-only" htmlFor="notes">Notes for other owners</label>
        <textarea
          className="input"
          id="notes"
          name="notes"
          rows={3}
          maxLength={500}
          placeholder="Vaccinated, loves feather toys, nervous around dogs…"
          defaultValue={v.notes}
        />
      </fieldset>

      <ErrorNote state={state} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Saving…" : catId ? "Save changes" : "Save cat profile"}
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
            <span className="inline-flex rounded-2xl border border-line px-3 py-1.5 text-sm peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30">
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
