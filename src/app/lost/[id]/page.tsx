import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { CatAvatar } from "@/components/CatGlyph";
import { CabinMap } from "@/components/map/CabinMap";
import { PostCard } from "@/components/posts/PostCard";
import { PostComposer } from "@/components/posts/PostComposer";
import { ReportButton } from "@/components/ReportButton";
import { decryptField } from "@/lib/crypto";
import { getBlockStatus, getCurrentOwner, getLostCat, getLostTimeline, getSightingSpots, nowLocal } from "@/lib/data";
import { formatWhen } from "@/lib/format";
import { resolveLostAlertAction } from "@/lib/lost-actions";

export const metadata: Metadata = { title: "Lost cat", robots: { index: false } };

export default function LostCatPage({ params, searchParams }: PageProps<"/lost/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-96" />}>
      <LostCat params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LostCat({ params, searchParams }: { params: PageProps<"/lost/[id]">["params"]; searchParams: PageProps<"/lost/[id]">["searchParams"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  // Last-seen spots are only for members, so the alert isn't a public map of where cats live.
  const viewer = await getCurrentOwner();
  if (!viewer) redirect("/signin");
  const lost = await getLostCat(id);
  if (!lost) notFound();
  const isOwner = viewer.id === lost.owner_id;
  const block = isOwner ? null : await getBlockStatus(viewer.id, lost.owner_id);
  if (block && (block.iBlocked || block.blockedMe)) notFound();

  const query = await searchParams;
  const alerted = Number(query.alerted);
  const before = Number(query.before);
  const [timeline, spots] = await Promise.all([
    getLostTimeline(id, viewer.id, Number.isInteger(before) && before > 0 ? before : undefined),
    getSightingSpots(id, viewer.id),
  ]);
  const paging = Number.isInteger(before) && before > 0;
  const missing = lost.status === "missing";
  const contact = missing && viewer.email_verified_at ? decryptField(lost.contact_enc, `lost_cats.contact:${id}`) : null;
  const now = nowLocal();

  const pins = [
    { lat: lost.lat, lng: lost.lng, title: `${lost.cat_name}: last seen`, subtitle: formatWhen(lost.last_seen_at) },
    ...spots.map((s) => ({
      lat: s.lat!,
      lng: s.lng!,
      title: `👀 ${s.author_name ?? "A member"}`,
      subtitle: `${s.seen_at ? formatWhen(s.seen_at) : ""}: ${s.body.slice(0, 60)}`,
      href: `/lost/${id}/posts/${s.id}`,
    })),
  ];

  return (
    <div className="grid gap-8 md:grid-cols-[1.5fr_1fr]">
      <article className="space-y-6">
        <Link href="/lost" className="text-sm font-semibold text-muted transition hover:text-primary">
          ← Lost cats nearby
        </Link>
        {query.created === "1" && (
          <p role="status" className="animate-pop rounded-2xl bg-good-soft px-4 py-3 font-semibold text-good">
            Your alert is up.{" "}
            {alerted > 0
              ? `We're emailing ${alerted} neighbour${alerted === 1 ? "" : "s"} who asked for alerts.`
              : "Nobody nearby has alerts on yet, so share this page with neighbours and local groups."}{" "}
            We&apos;re rooting for you. 💛
          </p>
        )}
        <header className="flex items-center gap-5">
          <Link href={`/cats/${lost.cat_id}`}>
            <CatAvatar id={lost.cat_id} size="lg" />
          </Link>
          <div>
            <span className={missing ? "chip-caution" : lost.status === "found" ? "chip" : "chip-lavender"}>
              {missing ? "🚨 Missing" : lost.status === "found" ? "🎉 Found and home" : "Alert closed"}
            </span>
            <h1 className="mt-2 text-4xl font-extrabold">{missing ? `Have you seen ${lost.cat_name}?` : lost.cat_name}</h1>
            <p className="mt-1 text-muted">
              {[lost.breed, `last seen ${formatWhen(lost.last_seen_at)}`].filter(Boolean).join(" · ")} · posted by{" "}
              <Link href={`/owners/${lost.owner_id}`} className="link">
                {lost.owner_name}
              </Link>
            </p>
          </div>
        </header>
        {lost.description && <p className="card whitespace-pre-line text-[17px] leading-relaxed">{lost.description}</p>}

        <section className="space-y-2">
          <h2 className="text-2xl font-bold">Where to look</h2>
          <CabinMap label={`Map of where ${lost.cat_name} was last seen and sightings`} pins={pins} className="h-80" />
          <p className="text-xs text-muted">The last-seen spot is rounded to about 100 m.</p>
        </section>

        <section aria-labelledby="timeline-heading" className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 id="timeline-heading" className="text-2xl font-bold">
              Sightings &amp; updates
            </h2>
            <p className="text-sm text-muted">
              {lost.sightings} sighting{lost.sightings === 1 ? "" : "s"} · {lost.posts} post{lost.posts === 1 ? "" : "s"}
            </p>
          </div>
          <div className="card overflow-visible p-0">
            {missing && !paging && (
              <div className="border-b border-line">
                <PostComposer
                  lostId={id}
                  me={{ id: viewer.id, name: viewer.name }}
                  around={{ lat: lost.lat, lng: lost.lng }}
                  now={now}
                  catName={lost.cat_name}
                  defaultKind={isOwner ? "post" : "sighting"}
                />
              </div>
            )}
            {paging && (
              <Link href={`/lost/${id}#timeline-heading`} className="block border-b border-line px-4 py-3 text-sm font-semibold text-primary hover:bg-canvas">
                ↑ Back to the newest posts
              </Link>
            )}
            {timeline.posts.length === 0 ? (
              <p className="px-4 py-10 text-center text-muted">
                {missing ? `No posts yet. Seen ${lost.cat_name}? Be the first to post. 🐾` : "No posts on this alert."}
              </p>
            ) : (
              <div className="divide-y divide-line">
                {timeline.posts.map((p) => (
                  <PostCard key={p.id} post={p} ctx={{ lostId: id, viewerId: viewer.id, alertOwnerId: lost.owner_id, catName: lost.cat_name, open: missing }} />
                ))}
              </div>
            )}
            {timeline.nextBefore && (
              <Link
                href={`/lost/${id}?before=${timeline.nextBefore}#timeline-heading`}
                className="block border-t border-line px-4 py-4 text-center text-sm font-semibold text-primary hover:bg-canvas"
              >
                Show older posts
              </Link>
            )}
          </div>
        </section>

        {!isOwner && (
          <div className="flex justify-end">
            <ReportButton targetType="lost_cat" targetId={id} label="Report this alert" />
          </div>
        )}
      </article>

      <aside className="card h-fit space-y-4 md:sticky md:top-24">
        {isOwner ? (
          missing ? (
            <>
              <h2 className="text-xl font-bold">Your alert</h2>
              <p className="text-sm text-muted">
                You get an email for every new post. Post updates in the timeline, and close the alert as soon as they&apos;re back.
              </p>
              <form action={resolveLostAlertAction.bind(null, id, "found")}>
                <button className="btn w-full">🎉 {lost.cat_name} is home!</button>
              </form>
              <form action={resolveLostAlertAction.bind(null, id, "closed")}>
                <button className="w-full text-xs text-muted hover:text-primary">Close the alert for another reason</button>
              </form>
            </>
          ) : (
            <p className="text-sm">This alert is closed.{lost.status === "found" && " Welcome home, " + lost.cat_name + "! 🏡"}</p>
          )
        ) : missing ? (
          <>
            <h2 className="text-xl font-bold">Seen {lost.cat_name}?</h2>
            {contact && (
              <p className="rounded-2xl bg-good-soft p-3 text-sm">
                📞 Call or text {lost.owner_name}: <a href={`tel:${contact.replace(/[^\d+]/g, "")}`} className="font-bold text-good">{contact}</a>
              </p>
            )}
            {lost.contact_enc && !viewer.email_verified_at && (
              <p className="text-xs text-muted">Confirm your email to see the owner&apos;s phone number.</p>
            )}
            <p className="text-sm text-muted">
              Don&apos;t chase them: a scared cat runs. Note where they went and post a sighting with the spot.
            </p>
            <a href="#timeline-heading" className="btn w-full">
              👀 Post a sighting
            </a>
          </>
        ) : (
          <p className="text-sm">
            {lost.status === "found" ? `${lost.cat_name} has been found. Thank you for looking! 🎉` : "This alert has been closed."}
          </p>
        )}
      </aside>
    </div>
  );
}
