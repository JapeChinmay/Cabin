"use client";

import { useActionState, useId, useState } from "react";
import type { FormState } from "@/lib/actions";
import type { LatLng } from "@/lib/geo";
import { createLostPostAction } from "@/lib/post-actions";
import { POST_MAX, postLength, type PostKind } from "@/lib/posts";
import { LocationPicker } from "../map/LocationPicker";
import { EyeIcon, PinIcon } from "./icons";
import { OwnerAvatar } from "./OwnerAvatar";

/**
 * The box for writing a post or a reply. Top-level posts choose a kind: a sighting (with an
 * optional time and spot on the map) or a general update. After a successful post the form
 * remounts, so every field starts fresh.
 */
export function PostComposer({
  lostId,
  parentId = null,
  me,
  around,
  now,
  catName,
  defaultKind = "sighting",
  placeholder,
  autoFocus = false,
}: {
  lostId: number;
  parentId?: number | null;
  me: { id: number; name: string };
  around: LatLng;
  now: string;
  catName: string;
  defaultKind?: PostKind;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await createLostPostAction(lostId, parentId, prev, form);
    if (result.saved) setFormKey((k) => k + 1);
    return result;
  }, {} as FormState);

  return (
    <div className="flex gap-3 px-4 py-3">
      <OwnerAvatar id={me.id} name={me.name} />
      <form key={formKey} action={action} className="min-w-0 flex-1">
        <Fields
          reply={parentId !== null}
          around={around}
          now={now}
          catName={catName}
          defaultKind={defaultKind}
          placeholder={placeholder}
          autoFocus={autoFocus}
          initialBody={state.error ? (state.values?.body ?? "") : ""}
          pending={pending}
        />
        {state.error && (
          <p role="alert" className="mt-2 rounded-xl bg-caution-soft px-3 py-2 text-sm text-caution">
            {state.error}
          </p>
        )}
        {state.saved && !pending && (
          <p role="status" className="mt-2 animate-pop text-sm font-semibold text-good">
            {state.message}
          </p>
        )}
      </form>
    </div>
  );
}

function Fields({
  reply,
  around,
  now,
  catName,
  defaultKind,
  placeholder,
  autoFocus,
  initialBody,
  pending,
}: {
  reply: boolean;
  around: LatLng;
  now: string;
  catName: string;
  defaultKind: PostKind;
  placeholder?: string;
  autoFocus: boolean;
  initialBody: string;
  pending: boolean;
}) {
  const [body, setBody] = useState(initialBody);
  const [kind, setKind] = useState<PostKind>(defaultKind);
  const [spot, setSpot] = useState(false);
  const bodyId = useId();
  const limitId = `${bodyId}-limit`;
  const used = postLength(body);
  const over = used > POST_MAX;
  const empty = body.trim().length === 0;
  const sighting = !reply && kind === "sighting";

  return (
    <div className="space-y-3">
      {!reply && (
        <div role="radiogroup" aria-label="What are you posting?" className="flex flex-wrap gap-2">
          <KindPill active={kind === "sighting"} onClick={() => setKind("sighting")}>
            <EyeIcon /> I saw {catName}
          </KindPill>
          <KindPill active={kind === "post"} onClick={() => setKind("post")}>
            💬 Tip or update
          </KindPill>
          <input type="hidden" name="kind" value={kind} />
        </div>
      )}
      <label className="sr-only" htmlFor={bodyId}>
        {reply ? "Your reply" : "Your post"}
      </label>
      <textarea
        id={bodyId}
        name="body"
        aria-describedby={limitId}
        aria-invalid={over || undefined}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl/Cmd + Enter posts, as on most social apps.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !empty && !over) e.currentTarget.form?.requestSubmit();
        }}
        autoFocus={autoFocus}
        rows={reply ? 1 : 2}
        maxLength={POST_MAX * 4}
        placeholder={placeholder ?? (reply ? "Post your reply" : sighting ? `Where and when did you see ${catName}?` : "Share a tip or an update")}
        className="block max-h-80 min-h-12 w-full resize-none bg-transparent py-2 text-[17px] leading-relaxed outline-none [field-sizing:content] placeholder:text-muted"
      />

      <p id={limitId} className="sr-only">Maximum {POST_MAX} characters.</p>
      <p role="status" aria-atomic="true" className="sr-only">
        {counterAnnouncement(POST_MAX - used)}
      </p>

      {sighting && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 ring-1 ring-line">
            <span className="text-muted">Seen</span>
            <input name="seen_at" type="datetime-local" max={now} defaultValue={now} className="bg-transparent font-semibold outline-none" />
          </label>
          <button
            type="button"
            onClick={() => setSpot((s) => !s)}
            aria-expanded={spot}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold ring-1 transition ${spot ? "bg-primary-soft text-primary ring-primary/30" : "bg-canvas text-ink ring-line hover:text-primary"}`}
          >
            <PinIcon /> {spot ? "Remove spot" : "Add the spot"}
          </button>
        </div>
      )}
      {sighting && spot && <LocationPicker center={around} label="Seen here" />}

      <div className="flex items-center justify-end gap-3 border-t border-line pt-3">
        {!empty && <CharCounter used={used} />}
        <button className="btn px-5 py-2 text-[15px]" disabled={pending || empty || over}>
          {pending ? "Posting…" : reply ? "Reply" : "Post"}
        </button>
      </div>
    </div>
  );
}

function KindPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition ${active ? "bg-ink text-white ring-ink" : "bg-surface text-ink ring-line hover:bg-canvas"}`}
    >
      {children}
    </button>
  );
}

// Announce milestones rather than interrupting screen readers after every keystroke.
function counterAnnouncement(left: number) {
  if (left < 0) return `Over the ${POST_MAX}-character limit.`;
  if (left === 0) return "Character limit reached.";
  if (left === 1) return "1 character left.";
  if (left <= 5) return "5 or fewer characters left.";
  if (left <= 10) return "10 or fewer characters left.";
  if (left <= 20) return "20 or fewer characters left.";
  return "";
}

/** A ring that fills as you type; shows the characters left near the end, and goes red past it. */
function CharCounter({ used }: { used: number }) {
  const left = POST_MAX - used;
  const r = 9;
  const c = 2 * Math.PI * r;
  const frac = Math.min(used / POST_MAX, 1);
  const color = left < 0 ? "#d0312d" : left <= 20 ? "#b7701a" : "var(--color-primary)";
  const big = left <= 20;
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 24 24" className={`transition-all ${big ? "h-7 w-7" : "h-5 w-5"}`} aria-hidden>
        <circle cx="12" cy="12" r={r} fill="none" stroke="var(--color-line)" strokeWidth="2.5" />
        <circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform="rotate(-90 12 12)"
          className="transition-[stroke-dashoffset] duration-150"
        />
      </svg>
      {big && (
        <span aria-hidden className={`text-xs font-semibold tabular-nums ${left < 0 ? "text-[#d0312d]" : "text-caution"}`}>{left}</span>
      )}
      <span className="sr-only">{left < 0 ? `${-left} characters over the limit` : `${left} characters left`}</span>
    </span>
  );
}
