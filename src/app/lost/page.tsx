import type { Metadata } from "next";
import Link from "next/link";
import { CatAvatar } from "@/components/CatGlyph";
import { EmptyState } from "@/components/EmptyState";
import { LostAlertList } from "@/components/profile/LostAlertList";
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
          <h1 className="text-3xl font-extrabold sm:text-4xl">🚨 Lost cats nearby</h1>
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
        <section aria-labelledby="your-alerts" className="space-y-3">
          <h2 id="your-alerts" className="section-title">
            Your open alerts
          </h2>
          <LostAlertList alerts={open} />
        </section>
      )}
      {!here ? (
        <EmptyState icon="🗺️" title="Set your neighbourhood first" action={{ href: "/me?tab=settings#location", label: "Set my neighbourhood" }}>
          We use it to show missing cats near you. You can also turn on email alerts there, so you hear about them straight away.
        </EmptyState>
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
          <Link href="/me?tab=settings#location" className="link">
            Turn on lost cat alerts
          </Link>
          .
        </p>
      )}
      {lost.length === 0 ? (
        <EmptyState icon="😺" title="No missing cats near you" compact>
          Every whisker accounted for. If a cat goes missing nearby, it&apos;ll show up here{alertsOn ? " and in your inbox" : ""}.
        </EmptyState>
      ) : (
        <>
          <CabinMap
            label="Map of where missing cats were last seen"
            pins={lost.map((l) => ({ lat: l.lat, lng: l.lng, title: l.cat_name, subtitle: `Last seen ${formatWhen(l.last_seen_at)}`, href: `/lost/${l.id}` }))}
            className="h-80"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {lost.map((l) => (
              <Link key={l.id} href={`/lost/${l.id}`} className="card card-hover group flex gap-4">
                <CatAvatar id={l.cat_id} size="md" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-display text-xl font-bold group-hover:text-primary">{l.cat_name}</p>
                    <span className="chip-caution shrink-0">{describeDistance(l.distance_km)}</span>
                  </div>
                  <p className="text-sm text-muted">{[l.breed, `last seen ${formatWhen(l.last_seen_at)}`].filter(Boolean).join(" · ")}</p>
                  {l.description && <p className="line-clamp-2 text-sm">{l.description}</p>}
                  <p className="pt-1 text-xs font-semibold text-primary">
                    {l.sightings} sighting{l.sightings === 1 ? "" : "s"} · Seen them? →
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </>
  );
}
