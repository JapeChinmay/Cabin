"use client";

import { CalendarDays, Clock } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CatCalendar } from "./CatCalendar";
import { addDays, clampStamp, dayLabel, isDayKey, outOfRange, timeLabel, todayKey } from "./dates";

type Preset = { label: string; hint: string; day: (today: string) => string; time: string | (() => string) };

const pad = (n: number) => String(n).padStart(2, "0");
const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Quick picks, in cat time. Future pickers (meetups) set a time on the chosen day; past pickers (last seen, sightings) count back from now. */
const FUTURE: Preset[] = [
  { label: "Sunbeam", hint: "10 AM", day: (t) => t, time: "10:00" },
  { label: "Catnap", hint: "2 PM", day: (t) => t, time: "14:00" },
  { label: "Dinner bell", hint: "6 PM", day: (t) => t, time: "18:00" },
];
const PAST: Preset[] = [
  { label: "Just now", hint: "", day: (t) => t, time: nowTime },
  { label: "Breakfast", hint: "7 AM", day: (t) => t, time: "07:00" },
  { label: "Night prowl", hint: "last night, 10 PM", day: (t) => addDays(t, -1), time: "22:00" },
];

/**
 * A date (or date and time) field that opens Cabin's cat calendar instead of the browser's picker.
 * It submits the same value the native input did ("YYYY-MM-DD" or "YYYY-MM-DDTHH:MM") under `name`,
 * so forms and server actions are unchanged. `min` and `max` work as on the native input.
 */
export function DatePicker({
  name,
  id,
  mode = "date",
  min,
  max,
  defaultValue,
  required,
  placeholder = "Pick a day",
  variant = "input",
  prefix,
  className = "",
}: {
  name: string;
  id?: string;
  mode?: "date" | "datetime";
  min?: string;
  max?: string;
  defaultValue?: string | null;
  required?: boolean;
  placeholder?: string;
  /** "input" looks like the app's text fields; "pill" is the small rounded chip used in the post composer. */
  variant?: "input" | "pill";
  /** A short word shown before the value in the pill variant, such as "Seen". */
  prefix?: string;
  className?: string;
}) {
  const initialDay = defaultValue && isDayKey(defaultValue.slice(0, 10)) ? defaultValue.slice(0, 10) : null;
  const [day, setDay] = useState<string | null>(initialDay);
  const [time, setTime] = useState(defaultValue && defaultValue.length >= 16 ? defaultValue.slice(11, 16) : "10:00");
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const autoId = useId();
  const buttonId = id ?? autoId;

  const value = !day ? "" : mode === "date" ? day : clampStamp(day, time, min, max);
  const shown = value ? (mode === "date" ? dayLabel(value) : `${dayLabel(value.slice(0, 10))} · ${timeLabel(value.slice(11, 16))}`) : null;

  // The panel is portalled to <body> (page wrappers animate with transforms, which would trap a fixed
  // element). On wide screens it sits under the field, or above it when there's no room below; on
  // phones CSS turns it into a bottom sheet and these coordinates are ignored.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = trigger.current?.getBoundingClientRect();
      const p = panel.current;
      if (!r || !p) return;
      const h = p.offsetHeight, w = p.offsetWidth;
      let top = r.bottom + 8;
      if (top + h > innerHeight - 8 && r.top - h - 8 > 8) top = r.top - h - 8;
      const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
      p.style.setProperty("--cal-top", `${Math.round(top)}px`);
      p.style.setProperty("--cal-left", `${Math.round(left)}px`);
    };
    place();
    addEventListener("scroll", place, true);
    addEventListener("resize", place);
    return () => {
      removeEventListener("scroll", place, true);
      removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!wrap.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const pick = (d: string) => {
    setDay(d);
    setInvalid(false);
    if (mode === "date") close();
  };

  // Past pickers count back from today; future ones apply to the chosen day (or today if none yet).
  const past = !!max && !min;
  const presets = (past ? PAST : FUTURE)
    .map((p) => {
      const base = past ? todayKey() : (day ?? todayKey());
      const t = typeof p.time === "function" ? p.time() : p.time;
      const d = p.day(base);
      const stamp = `${d}T${t}`;
      const ok = !outOfRange(d, min, max) && !(min && min.length > 10 && stamp < min) && !(max && max.length > 10 && stamp > max);
      return { ...p, d, t, ok };
    })
    .filter((p) => p.ok);

  const [hh, mm] = time.split(":").map(Number);
  const setPart = (h: number, m: number) => setTime(`${pad(h)}:${pad(m)}`);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (!minutes.includes(mm)) minutes.push(mm);
  minutes.sort((a, b) => a - b);

  const triggerClass =
    variant === "pill"
      ? "inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-sm ring-1 ring-line transition hover:ring-primary/40"
      : `input flex items-center gap-2.5 text-left ${invalid ? "border-caution ring-4 ring-caution/15" : ""}`;

  return (
    <div ref={wrap} className={`relative ${variant === "pill" ? "inline-block" : ""} ${className}`}>
      <button
        ref={trigger}
        id={buttonId}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={triggerClass}
      >
        {variant === "pill" ? (
          <>
            {prefix && <span className="text-muted">{prefix}</span>}
            <span className="font-semibold">{shown ?? placeholder}</span>
          </>
        ) : (
          <>
            <CalendarDays aria-hidden className={`h-4 w-4 shrink-0 ${shown ? "text-primary" : "text-muted"}`} />
            <span className={shown ? "font-semibold text-ink" : "text-muted/70"}>{shown ?? placeholder}</span>
          </>
        )}
      </button>

      {/* What the form submits. Not readOnly, so `required` still blocks an empty submit. */}
      <input
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        name={name}
        value={value}
        required={required}
        onChange={() => {}}
        onInvalid={(e) => {
          e.preventDefault();
          setInvalid(true);
          trigger.current?.focus();
        }}
      />
      {invalid && (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-caution">
          Pick a day first. The cats are waiting.
        </p>
      )}

      {open &&
        createPortal(
        <>
          <div aria-hidden className="fixed inset-0 z-[60] bg-ink/25 backdrop-blur-[1px] sm:hidden" onPointerDown={() => setOpen(false)} />
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={mode === "date" ? "Choose a date" : "Choose a date and time"}
            className="fixed inset-x-3 bottom-3 z-[61] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-4 text-ink shadow-pop animate-pop sm:inset-x-auto sm:bottom-auto sm:left-(--cal-left) sm:top-(--cal-top) sm:w-[21rem]"
          >
            <CatCalendar value={day} min={min} max={max} onPick={pick} autoFocus />

            {mode === "datetime" && (
              <div className="mt-4 border-t border-line pt-4">
                <div className="flex items-center gap-2">
                  <Clock aria-hidden className="h-4 w-4 text-muted" />
                  <span className="text-sm font-semibold">Time</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <select
                      aria-label="Hour"
                      value={hh % 12 || 12}
                      onChange={(e) => setPart((Number(e.target.value) % 12) + (hh >= 12 ? 12 : 0), mm)}
                      className="h-10 rounded-xl border border-line bg-canvas px-2 text-sm font-semibold tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <span className="font-bold text-muted">:</span>
                    <select
                      aria-label="Minutes"
                      value={mm}
                      onChange={(e) => setPart(hh, Number(e.target.value))}
                      className="h-10 rounded-xl border border-line bg-canvas px-2 text-sm font-semibold tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
                    >
                      {minutes.map((m) => (
                        <option key={m} value={m}>
                          {pad(m)}
                        </option>
                      ))}
                    </select>
                    <div role="group" aria-label="AM or PM" className="flex rounded-xl bg-canvas p-0.5 ring-1 ring-line">
                      {(["AM", "PM"] as const).map((p) => {
                        const on = (p === "PM") === hh >= 12;
                        return (
                          <button
                            key={p}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setPart((hh % 12) + (p === "PM" ? 12 : 0), mm)}
                            className={`h-9 rounded-[10px] px-2.5 text-xs font-bold transition ${on ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
                          >
                            {p}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                {day && value.slice(11, 16) !== time && (
                  <p className="mt-2 text-xs text-muted">Moved to {timeLabel(value.slice(11, 16))}, the closest time allowed.</p>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {mode === "datetime"
                ? presets.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setDay(p.d);
                        setTime(p.t);
                        setInvalid(false);
                      }}
                      className="pill"
                    >
                      {p.label}
                      {p.hint && <span className="font-normal text-muted">{p.hint}</span>}
                    </button>
                  ))
                : !outOfRange(todayKey(), min, max) && (
                    <button type="button" onClick={() => pick(todayKey())} className="pill">
                      Today
                    </button>
                  )}
              {!required && day && (
                <button
                  type="button"
                  onClick={() => {
                    setDay(null);
                    if (mode === "date") close();
                  }}
                  className="btn-quiet text-sm"
                >
                  Clear
                </button>
              )}
              {mode === "datetime" && (
                <button type="button" onClick={close} className="btn btn-sm ml-auto">
                  Done
                </button>
              )}
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
