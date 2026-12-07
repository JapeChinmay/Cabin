import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CabinMap } from "@/components/map/CabinMap";
import { getCurrentOwner, getLostCatsNear, getOwnerLocation, getOwnerLostCats } from "@/lib/data";
import { LOST_ALERT_KM } from "@/lib/notify";
import { formatWhen } from "@/lib/format";
import { describeDistance } from "@/lib/geo";

export const metadata: Metadata = { title: "Lost cats nearby" };

export default function LostPage() {
  return (
    <div className="space-y-6">
      <header className="flex animate-fade-up flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Within {LOST_ALERT_KM} km</p>
          <h1 className="text-4xl font-extrabold">🚨 Lost cats nearby</h1>
          <p className="mt-1 max-w-2xl text-muted">
            Missing cats near your neighbourhood. Check sheds, garages and under cars: scared cats usually hide close to
            home and stay quiet.
          </p>
        </div>
        <Link href="/lost/new" className="btn">
          My cat is missing
        </Link>
      </header>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <LostList />
      </Suspense>
    </div>
  );
}

async function LostList() {
  const me = await getCurrentOwner();
  if (!me) redirect("/signin");
  const [here, mine] = await Promise.all([getOwnerLocation(me.id), getOwnerLostCats(me.id)]);
  const open = mine.filter((l) => l.status === "missing");

  return (
    <>
      {open.length > 0 && (
        <section className="card space-y-2 border-2 border-caution/40">
          <h2 className="text-xl font-bold">Your alerts</h2>
          <ul className="space-y-1">
            {open.map((l) => (
              <li key={l.id}>
                <Link href={`/lost/${l.id}`} className="link">
                  {l.cat_name}: {l.sightings} sighting{l.sightings === 1 ? "" : "s"} so far →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!here ? (
        <div className="card flex flex-col items-center gap-3 border-2 border-dashed border-primary/30 p-10 text-center">
          <span className="animate-float text-5xl">🗺️</span>
          <h2 className="text-2xl font-bold">Set your neighbourhood first</h2>
          <p className="max-w-md text-sm text-muted">
            We use it to show missing cats near you. You can also turn on email alerts there, so you hear about them straight away.
          </p>
          <Link href="/me#location" className="btn">
            Set my neighbourhood
          </Link>
        </div>
      ) : (
        <Nearby meId={me.id} here={here} alertsOn={!!me.lost_alerts} />
      )}
    </>
  );
}

async function Nearby({ meId, here, alertsOn }: { meId: number; here: { lat: number; lng: number }; alertsOn: boolean }) {
  const lost = await getLostCatsNear(here, meId);
  return (
    <>
      {!alertsOn && (
        <p className="rounded-2xl bg-lavender-soft/60 px-4 py-3 text-sm">
          🔔 Want an email when a cat goes missing near you?{" "}
          <Link href="/me#location" className="link">
            Turn on lost cat alerts
          </Link>
          .
        </p>
      )}
      {lost.length === 0 ? (
        <p className="card p-8 text-center text-muted">No missing cats near you right now. Every whisker accounted for. 😺</p>
      ) : (
        <>
          <CabinMap
            label="Map of where missing cats were last seen"
            pins={lost.map((l) => ({ lat: l.lat, lng: l.lng, title: l.cat_name, subtitle: `Last seen ${formatWhen(l.last_seen_at)}`, href: `/lost/${l.id}` }))}
            className="h-80"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {lost.map((l) => (
              <Link key={l.id} href={`/lost/${l.id}`} className="card card-hover space-y-1">
                <p className="font-display text-xl font-bold">{l.cat_name}</p>
                <p className="text-sm text-muted">
                  {[l.breed, `last seen ${formatWhen(l.last_seen_at)}`, describeDistance(l.distance_km)].filter(Boolean).join(" · ")}
                </p>
                {l.description && <p className="line-clamp-2 text-sm">{l.description}</p>}
                <p className="text-xs font-semibold text-primary">
                  {l.sightings} sighting{l.sightings === 1 ? "" : "s"} · Seen them? →
                </p>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
