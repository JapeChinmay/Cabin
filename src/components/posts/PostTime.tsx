"use client";

import { timeAgo } from "@/lib/posts";

const iso = (utcStamp: string) => `${utcStamp.replace(" ", "T")}Z`;

/** "3h" on timelines, with the full date on hover. Shown in the reader's own time zone. */
export function PostTime({ stamp, full = false }: { stamp: string; full?: boolean }) {
  const d = new Date(iso(stamp));
  const long = d.toLocaleString(undefined, { hour: "numeric", minute: "2-digit", day: "numeric", month: "short", year: "numeric" });
  const fullText = `${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
  return (
    <time dateTime={iso(stamp)} title={long} suppressHydrationWarning>
      {full ? fullText : timeAgo(stamp)}
    </time>
  );
}
