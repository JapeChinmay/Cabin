import Link from "next/link";
import { CatAvatar } from "@/components/CatGlyph";
import { formatWhen } from "@/lib/format";
import type { LostCat } from "@/types";
import { AlertStatusDot } from "./ActivityFeed";

/** A compact list of lost cat alerts with their status, for profiles. */
export function LostAlertList({ alerts }: { alerts: LostCat[] }) {
  return (
    <ul className="card divide-y divide-line overflow-hidden p-0">
      {alerts.map((l) => (
        <li key={l.id}>
          <Link href={`/lost/${l.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas">
            <CatAvatar id={l.cat_id} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-3 font-semibold">
                <span className="group-hover:text-primary">{l.cat_name}</span>
                <AlertStatusDot status={l.status} />
              </p>
              <p className="truncate text-sm text-muted">
                Last seen {formatWhen(l.last_seen_at)} · {l.sightings} sighting{l.sightings === 1 ? "" : "s"} · {l.posts} post
                {l.posts === 1 ? "" : "s"}
              </p>
            </div>
            <span aria-hidden className="text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
