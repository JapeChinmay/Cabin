"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/actions";
import type { LatLng } from "@/lib/geo";
import { createLostAlertAction } from "@/lib/lost-actions";
import { LocationPicker } from "./map/LocationPicker";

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

export function LostAlertForm({
  cats,
  defaultCat,
  near,
  now,
}: {
  cats: { id: number; name: string }[];
  defaultCat?: number;
  near: LatLng | null;
  now: string;
}) {
  const [state, action, pending] = useActionState(createLostAlertAction, {} as FormState);
  const v = state.values ?? {};
  const picked = v.lat && v.lng ? { lat: Number(v.lat), lng: Number(v.lng) } : null;
  return (
    <form action={action} className="card space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="cat_id">Which cat?</label>
          <select className="input" id="cat_id" name="cat_id" required defaultValue={v.cat_id ?? String(defaultCat ?? "")}>
            <option value="" disabled>
              Choose…
            </option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="last_seen_at">Last seen</label>
          <input className="input" id="last_seen_at" name="last_seen_at" type="datetime-local" required max={now} defaultValue={v.last_seen_at ?? now} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="description">How to recognise them</label>
        <textarea
          className="input"
          id="description"
          name="description"
          rows={3}
          maxLength={1000}
          defaultValue={v.description}
          placeholder="Colour and markings, collar, microchipped?, shy or friendly with strangers…"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="label">Where were they last seen?</legend>
        <LocationPicker key={picked ? "picked" : "empty"} initial={picked} center={near} label="Last seen here" />
        <p className="text-xs text-muted">Shown to signed-in members rounded to about 100 m, so neighbours know where to look.</p>
      </fieldset>
      <div>
        <label className="label" htmlFor="contact">Phone number for people who find them (optional)</label>
        <input className="input" id="contact" name="contact" type="tel" maxLength={30} autoComplete="tel" defaultValue={v.contact} />
        <p className="mt-1 text-xs text-muted">Stored encrypted and only shown to signed-in members with a confirmed email.</p>
      </div>
      <Notes state={state} pending={pending} />
      <button className="btn w-full" disabled={pending}>
        {pending ? "Sending the alert…" : "🚨 Post alert and email neighbours"}
      </button>
    </form>
  );
}
