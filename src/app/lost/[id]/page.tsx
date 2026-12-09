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
import { canReopenLostAlert, getBlockStatus, getCatRefs, getCurrentOwner, getLostCat, getLostHelpers, getLostTimeline, getSightingSpots, getThankablePeople, nowLocal } from "@/lib/data";
import { formatWhen } from "@/lib/format";
import { CloseAlertDialog, FoundDialog, ReopenForm } from "@/components/lost/AlertStatusForms";
import { FOUND_VIA_LABELS, REOPEN_DAYS } from "@/lib/posts";
import type { LostCat as LostAlert } from "@/types";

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
  const [timeline, spots, helpers] = await Promise.all([
    getLostTimeline(id, viewer.id, Number.isInteger(before) && before > 0 ? before : undefined),
    getSightingSpots(id, viewer.id),
    lost.status === "found" ? getLostHelpers(id) : Promise.resolve([]),
  ]);
  const people = isOwner && lost.status === "missing" ? await getThankablePeople(id, viewer.id) : [];
  const reopenable = isOwner && lost.status !== "missing" && (await canReopenLostAlert(id, REOPEN_DAYS));
  const paging = Number.isInteger(before) && before > 0;
  const missing = lost.status === "missing";
  const contact = missing && viewer.email_verified_at ? decryptField(lost.contact_enc, `lost_cats.contact:${id}`) : null;
  const now = nowLocal();
  const found = lost.status === "found";
  const thanks = helpers.filter((h) => h.thanked).map((h) => h.name);
  const ctx = {
    lostId: id,
    viewerId: viewer.id,
    alertOwnerId: lost.owner_id,
    catName: lost.cat_name,
    open: missing,
    thanks,
    foundVia: lost.found_via ? FOUND_VIA_LABELS[lost.found_via] : null,
    resolvedPostId: lost.resolved_post_id,
  };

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
    <div className="space-y-6">
      <Link href="/lost" className="block w-fit text-sm font-semibold text-muted transition hover:text-primary">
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
      <header
        className={`relative overflow-hidden rounded-[2rem] border p-5 sm:p-8 ${
          found
            ? "animate-celebrate border-good/20 bg-linear-to-br from-good-soft via-surface to-surface"
            : missing
              ? "border-caution/20 bg-linear-to-br from-caution-soft/70 via-surface to-surface"
              : "border-line bg-surface"
        }`}
      >
        <div className="flex items-center gap-4 sm:gap-5">
          <Link
            href={`/cats/${lost.cat_id}`}
            className="shrink-0 transition-transform duration-300 hover:scale-105 max-sm:[&>*]:h-14 max-sm:[&>*]:w-14 max-sm:[&>*]:p-2.5"
          >
            <CatAvatar id={lost.cat_id} size="lg" />
          </Link>
          <div className="min-w-0">
            <StatusChip status={lost.status} />
            <h1 className="mt-2 text-2xl font-extrabold sm:text-4xl">
              {missing ? `Have you seen ${lost.cat_name}?` : found ? `${lost.cat_name} is home! 🎉` : lost.cat_name}
            </h1>
            <p className="mt-1 text-sm text-muted sm:text-base">
              {[lost.breed, `last seen ${formatWhen(lost.last_seen_at)}`].filter(Boolean).join(" · ")} · posted by{" "}
              <Link href={`/owners/${lost.owner_id}`} className="link">
                {lost.owner_name}
              </Link>
            </p>
          </div>
        </div>
        {lost.description && <p className="mt-5 whitespace-pre-line text-[17px] leading-relaxed">{lost.description}</p>}
      </header>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <article className="min-w-0 space-y-8">
          <section className="space-y-2">
            <h2 className="section-title">{missing ? "Where to look" : "Where they were seen"}</h2>
            <CabinMap label={`Map of where ${lost.cat_name} was last seen and sightings`} pins={pins} className="h-80" />
            <p className="text-xs text-muted">The last-seen spot is rounded to about 100 m.</p>
          </section>

          <section aria-labelledby="timeline-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="timeline-heading" className="section-title">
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
                    me={{ id: viewer.id, name: viewer.name, cats: (await getCatRefs([viewer.id])).get(viewer.id) }}
                    around={{ lat: lost.lat, lng: lost.lng }}
                    now={now}
                    catName={lost.cat_name}
                    defaultKind={isOwner ? "post" : "sighting"}
                  />
                </div>
              )}
              {!missing && !paging && (
                <p className="border-b border-line px-4 py-3 text-sm text-muted">
                  {found
                    ? `New posts and replies are off now that ${lost.cat_name} is home. You can still like and share.`
                    : "This alert is closed, so new posts and replies are off."}
                </p>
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
                    <PostCard key={p.id} post={p} ctx={ctx} />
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

        <aside className="card order-first h-fit space-y-4 md:order-none md:sticky md:top-24">
          {isOwner ? (
            missing ? (
              <>
                <h2 className="text-xl font-bold">Your alert</h2>
                <p className="text-sm text-muted">
                  You get an email for every new post. Post updates in the timeline, and let everyone know as soon as {lost.cat_name} is
                  back.
                </p>
                <FoundDialog lostId={id} catName={lost.cat_name} people={people} />
                <CloseAlertDialog lostId={id} catName={lost.cat_name} />
              </>
            ) : (
              <ResolvedPanel lost={lost} helpers={helpers.length} owner reopenable={reopenable} />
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
            <ResolvedPanel lost={lost} helpers={helpers.length} />
          )}
        </aside>
      </div>
    </div>
  );
}

function StatusChip({ status }: { status: LostAlert["status"] }) {
  if (status === "missing") return <span className="chip-caution">🚨 Missing</span>;
  if (status === "found") return <span className="chip">🎉 Found and home</span>;
  return <span className="chip-lavender">🔒 Alert closed</span>;
}

/** The sidebar once an alert is found or closed. Owners can reopen it for a few days. */
function ResolvedPanel({
  lost,
  helpers,
  owner = false,
  reopenable = false,
}: {
  lost: LostAlert;
  helpers: number;
  owner?: boolean;
  reopenable?: boolean;
}) {
  const found = lost.status === "found";
  const resolvedMs = lost.resolved_at ? Date.parse(`${lost.resolved_at.replace(" ", "T")}Z`) : 0;
  const reopenUntil = resolvedMs + REOPEN_DAYS * 24 * 60 * 60 * 1000;
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl p-4 ${found ? "bg-good-soft" : "bg-lavender-soft/60"}`}>
        <p className="text-3xl" aria-hidden>
          {found ? "🏡" : "🔒"}
        </p>
        <h2 className="mt-1 text-xl font-bold">{found ? `Welcome home, ${lost.cat_name}!` : "This alert is closed"}</h2>
        {lost.resolved_at && (
          <p className="mt-1 text-sm text-muted">
            {found ? "Found" : "Closed"} {new Date(resolvedMs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            {found && lost.found_via ? ` · ${FOUND_VIA_LABELS[lost.found_via]}` : ""}
          </p>
        )}
        {found && (
          <p className="mt-2 text-sm">
            {helpers > 0
              ? `${helpers} neighbour${helpers === 1 ? "" : "s"} helped bring ${lost.cat_name} home. 💛`
              : owner
                ? "Thanks for letting everyone know."
                : "Thank you for looking! 💛"}
          </p>
        )}
      </div>
      {lost.resolved_post_id && (
        <Link href={`/lost/${lost.id}/posts/${lost.resolved_post_id}`} className="btn-ghost w-full">
          {found ? "See the good news" : "See the update"}
        </Link>
      )}
      {reopenable && (
        <div className="space-y-2 border-t border-line pt-4">
          <p className="text-xs text-muted">
            Tapped by mistake, or out again? You can reopen this alert until{" "}
            {new Date(reopenUntil).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. Neighbours won&apos;t be emailed again.
          </p>
          <ReopenForm lostId={lost.id} catName={lost.cat_name} />
        </div>
      )}
    </div>
  );
}
