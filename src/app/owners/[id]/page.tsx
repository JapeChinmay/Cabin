import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockButton } from "@/components/BlockButton";
import { CatCard } from "@/components/CatCard";
import { EmptyState } from "@/components/EmptyState";
import { FriendButton } from "@/components/FriendButton";
import { MeetupCard } from "@/components/MeetupCard";
import { ActivityFeed, parseActivityTab } from "@/components/profile/ActivityFeed";
import { Tabs } from "@/components/profile/Tabs";
import { ReportButton } from "@/components/ReportButton";
import { getBlockStatus, getCatsForOwner, getCurrentOwner, getFriendStatuses, getMeetupsForOwner, getOwner, nowLocal } from "@/lib/data";
import type { ActivityTab } from "@/types";

type ProfileTab = "cats" | "meetups" | "activity";

export default function OwnerPage({ params, searchParams }: PageProps<"/owners/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <OwnerProfile params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function OwnerProfile({
  params,
  searchParams,
}: {
  params: PageProps<"/owners/[id]">["params"];
  searchParams: PageProps<"/owners/[id]">["searchParams"];
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [owner, viewer] = await Promise.all([getOwner(id), getCurrentOwner()]);
  if (!owner) notFound();
  const query = await searchParams;
  const [cats, meetups] = await Promise.all([getCatsForOwner(owner.id), getMeetupsForOwner(owner.id)]);
  const now = nowLocal();
  const hosting = meetups.filter((m) => m.host_id === owner.id && m.starts_at >= now);
  const isMe = viewer?.id === owner.id;
  const block = viewer && !isMe ? await getBlockStatus(viewer.id, owner.id) : null;
  const blocked = !!block && (block.iBlocked || block.blockedMe);
  const friendStatus = viewer && !isMe && !blocked ? ((await getFriendStatuses(viewer.id)).get(owner.id) ?? "none") : null;
  const helped = owner.helped_count ?? 0;

  // Activity is about lost cat alerts, which are for signed-in members only.
  const canSeeActivity = !!viewer && !blocked;
  const tabs: { key: ProfileTab; label: string; count?: number }[] = [
    { key: "cats", label: "Cats", count: cats.length },
    { key: "meetups", label: "Hosting", count: hosting.length },
    ...(canSeeActivity ? [{ key: "activity" as const, label: "Activity" }] : []),
  ];
  const tab: ProfileTab = tabs.some((t) => t.key === query.tab) ? (query.tab as ProfileTab) : "cats";
  const base = `/owners/${owner.id}`;

  return (
    <div className="space-y-8">
      <header className="animate-fade-up overflow-hidden rounded-[2rem] border border-lavender/10 bg-linear-to-br from-lavender-soft via-canvas to-canvas p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-lavender font-display text-3xl font-bold text-white shadow-soft">
              {owner.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="text-3xl font-extrabold sm:text-4xl">{owner.name}</h1>
              <p className="mt-1 text-sm text-muted">
                {[owner.city && `📍 ${owner.city}`, owner.created_at && `Joined ${new Date(`${owner.created_at.replace(" ", "T")}Z`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {owner.bio && <p className="mt-2 max-w-xl">{owner.bio}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isMe && (
              <Link href="/me?tab=settings#profile" className="btn-ghost">
                Edit my profile
              </Link>
            )}
            {friendStatus && <FriendButton ownerId={owner.id} status={friendStatus} />}
            {block?.iBlocked && <span className="chip-caution">⛔ You blocked {owner.name}</span>}
          </div>
        </div>
        {helped > 0 && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-good-soft px-3.5 py-1.5 text-sm font-semibold text-good ring-1 ring-good/15">
            💛 Helped bring {helped} {helped === 1 ? "cat" : "cats"} home
          </p>
        )}
      </header>

      <Tabs label={`${owner.name}'s profile`} current={tab} items={tabs.map((t) => ({ ...t, href: t.key === "cats" ? base : `${base}?tab=${t.key}` }))} />

      {tab === "cats" &&
        (cats.length === 0 ? (
          <EmptyState icon="🐱" title="No cats yet" compact>
            {owner.name} hasn&apos;t added a cat profile.
          </EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((c, i) => (
              <CatCard key={c.id} cat={c} index={i} />
            ))}
          </div>
        ))}

      {tab === "meetups" &&
        (hosting.length === 0 ? (
          <EmptyState icon="🗓️" title="Nothing coming up" compact>
            {owner.name} isn&apos;t hosting any meetups right now.
          </EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {hosting.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        ))}

      {tab === "activity" && viewer && (
        <div className="max-w-2xl">
          <ActivityFeed
            ownerId={owner.id}
            viewerId={viewer.id}
            tab={parseActivityTab(query.show, isMe)}
            before={typeof query.before === "string" ? query.before : undefined}
            href={(t: ActivityTab, before?: string) =>
              `${base}?tab=activity${t === "posts" ? "" : `&show=${t}`}${before ? `&before=${encodeURIComponent(before)}` : ""}`
            }
          />
        </div>
      )}

      {viewer && !isMe && (
        <div className="flex flex-wrap items-start justify-end gap-4 border-t border-line pt-4">
          <BlockButton ownerId={owner.id} blocked={!!block?.iBlocked} name={owner.name} />
          <ReportButton targetType="owner" targetId={owner.id} label={`Report ${owner.name}`} />
        </div>
      )}
    </div>
  );
}
