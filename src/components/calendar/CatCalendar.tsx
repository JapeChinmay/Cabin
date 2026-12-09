"use client";

import { ChevronLeft, ChevronRight, PawPrint } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CatGlyph } from "../CatGlyph";
import styles from "./calendar.module.css";
import { addDays, addMonths, catDay, clampDay, dayLabel, monthCells, monthTitle, outOfRange, parseDay, todayKey } from "./dates";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/**
 * A month grid in Cabin's style. Today wears cat ears, the chosen day is a paw pad with toe beans,
 * and cat days around the world get a little paw. Arrow keys move by day and week, Page Up/Down by
 * month, Home/End to the start or end of the week; Enter or Space picks.
 */
export function CatCalendar({
  value,
  min,
  max,
  onPick,
  autoFocus,
}: {
  value: string | null;
  min?: string;
  max?: string;
  onPick: (day: string) => void;
  autoFocus?: boolean;
}) {
  const today = todayKey();
  const [focusKey, setFocusKey] = useState(() => clampDay(value ?? today, min, max));
  const [slide, setSlide] = useState<"left" | "right" | null>(null);
  const moved = useRef(autoFocus ?? false);
  const cells = useRef(new Map<string, HTMLButtonElement>());

  const { year, month } = parseDay(focusKey);
  const days = monthCells(year, month);
  const firstOfMonth = days.find((c) => c.inMonth)!.key;
  const lastOfMonth = days.findLast((c) => c.inMonth)!.key;
  const canPrev = !min || firstOfMonth > min.slice(0, 10);
  const canNext = !max || lastOfMonth < max.slice(0, 10);

  // Keyboard moves keep focus on the grid; mouse clicks on the month arrows leave it where it was.
  useEffect(() => {
    if (!moved.current) return;
    cells.current.get(focusKey)?.focus({ preventScroll: true });
    moved.current = false;
  }, [focusKey]);

  const go = (key: string, byKeyboard: boolean) => {
    const next = clampDay(key, min, max);
    if (next === focusKey) return;
    if (next.slice(0, 7) !== focusKey.slice(0, 7)) setSlide(next > focusKey ? "right" : "left");
    moved.current = byKeyboard;
    setFocusKey(next);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, key: string) => {
    const { weekday } = days.find((c) => c.key === key) ?? { weekday: 0 };
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(key, -1),
      ArrowRight: () => addDays(key, 1),
      ArrowUp: () => addDays(key, -7),
      ArrowDown: () => addDays(key, 7),
      PageUp: () => addMonths(key, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(key, e.shiftKey ? 12 : 1),
      Home: () => addDays(key, -weekday),
      End: () => addDays(key, 6 - weekday),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    go(move(), true);
  };

  const note = catDay(value ?? focusKey);

  return (
    <div className="select-none">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => go(addMonths(focusKey, -1), false)}
          disabled={!canPrev}
          aria-label="Previous month"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-primary-soft hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronLeft aria-hidden className="h-5 w-5" />
        </button>
        <p aria-live="polite" className="flex flex-1 items-center justify-center gap-2 font-display text-[17px] font-bold">
          <CatGlyph className="h-5 w-5 text-primary" />
          {monthTitle(year, month)}
        </p>
        <button
          type="button"
          onClick={() => go(addMonths(focusKey, 1), false)}
          disabled={!canNext}
          aria-label="Next month"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-primary-soft hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronRight aria-hidden className="h-5 w-5" />
        </button>
      </div>

      <div role="grid" aria-label={monthTitle(year, month)} className="mt-2">
        <div role="row" className="grid grid-cols-7">
          {WEEKDAYS.map((w, i) => (
            <span
              key={w}
              role="columnheader"
              aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i]}
              className={`pb-1 text-center text-[11px] font-bold ${i === 0 || i === 6 ? "text-lavender" : "text-muted"}`}
            >
              {w}
            </span>
          ))}
        </div>
        <div
          key={`${year}-${month}`}
          className={`${styles.grid} ${slide === "left" ? styles.fromLeft : slide === "right" ? styles.fromRight : ""}`}
        >
          {Array.from({ length: 6 }, (_, r) => (
            <div role="row" key={r} className="grid grid-cols-7 gap-y-1.5 pt-1.5">
              {days.slice(r * 7, r * 7 + 7).map((c) => {
                const disabled = outOfRange(c.key, min, max);
                const picked = c.key === value;
                const isToday = c.key === today;
                const special = catDay(c.key);
                const weekend = c.weekday === 0 || c.weekday === 6;
                return (
                  <div role="gridcell" key={c.key} aria-selected={picked} className="flex justify-center">
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) cells.current.set(c.key, el);
                        else cells.current.delete(c.key);
                      }}
                      tabIndex={c.key === focusKey ? 0 : -1}
                      disabled={disabled}
                      onClick={() => onPick(c.key)}
                      onKeyDown={(e) => onKey(e, c.key)}
                      onFocus={() => c.key !== focusKey && setFocusKey(c.key)}
                      aria-label={`${dayLabel(c.key, "long")}${isToday ? ", today" : ""}${special ? `, ${special}` : ""}`}
                      aria-current={isToday ? "date" : undefined}
                      title={special ?? undefined}
                      className={[
                        "relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition duration-150",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                        picked
                          ? `${styles.pad} bg-primary text-white shadow-[0_6px_14px_-6px_rgb(255_111_79/0.8)]`
                          : isToday
                            ? "bg-primary-soft text-primary hover:bg-primary hover:text-white"
                            : disabled
                              ? "cursor-not-allowed text-muted/35 line-through decoration-muted/30"
                              : `${c.inMonth ? (weekend ? "text-lavender" : "text-ink") : "text-muted/50"} hover:bg-primary-soft hover:text-primary`,
                        isToday ? styles.ears : "",
                      ].join(" ")}
                    >
                      {picked && !isToday && (
                        <span className={styles.beans} aria-hidden>
                          <span />
                          <span />
                          <span />
                        </span>
                      )}
                      {c.day}
                      {special && (
                        <PawPrint aria-hidden strokeWidth={2.6} className={`absolute bottom-0.5 h-2.5 w-2.5 ${picked ? "text-white" : "text-lavender"}`} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {note && (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-lavender-soft px-3 py-2 text-xs font-semibold text-lavender">
          <PawPrint aria-hidden className="h-4 w-4 shrink-0" />
          {note}
        </p>
      )}
    </div>
  );
}
