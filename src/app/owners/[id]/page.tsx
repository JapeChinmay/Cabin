import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatCard } from "@/components/CatCard";
import { BlockButton } from "@/components/BlockButton";
import { FriendButton } from "@/components/FriendButton";
import { ReportButton } from "@/components/ReportButton";
import { MeetupCard } from "@/components/MeetupCard";
import { getBlockStatus, getCatsForOwner, getCurrentOwner, getFriendStatuses, getMeetupsForOwner, getOwner, nowLocal } from "@/lib/data";

export default function OwnerPage({ params }: PageProps<"/owners/[id]">) {
  return (
    <Suspense fallback={<div className="skeleton h-64" />}>
      <OwnerProfile params={params} />
    </Suspense>
  );
}

async function OwnerProfile({ params }: { params: PageProps<"/owners/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [owner, viewer] = await Promise.all([getOwner(id), getCurrentOwner()]);
  if (!owner) notFound();
  const [cats, meetups] = await Promise.all([getCatsForOwner(owner.id), getMeetupsForOwner(owner.id)]);
  const now = nowLocal();
  const hosting = meetups.filter((m) => m.host_id === owner.id && m.starts_at >= now);
  const isMe = viewer?.id === owner.id;
  const block = viewer && !isMe ? await getBlockStatus(viewer.id, owner.id) : null;
  const blocked = !!block && (block.iBlocked || block.blockedMe);
  const friendStatus = viewer && !isMe && !blocked ? ((await getFriendStatuses(viewer.id)).get(owner.id) ?? "none") : null;

  return (
    <div className="space-y-12">
      <header className="flex animate-fade-up flex-wrap items-center justify-between gap-6 rounded-[2.5rem] bg-gradient-to-br from-lavender-soft to-canvas p-8 sm:p-10">
        <div className="flex items-center gap-5">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-lavender font-display text-3xl font-bold text-white">
            {owner.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-4xl font-extrabold">{owner.name}</h1>
            <p className="mt-1 text-muted">
              {owner.city ? `📍 ${owner.city} · ` : ""}
              {cats.length} {cats.length === 1 ? "cat" : "cats"}
            </p>
            {owner.bio && <p className="mt-2 max-w-xl">{owner.bio}</p>}
          </div>
        </div>
        {isMe && (
          <Link href="/me" className="btn-ghost">
            Edit my profile
          </Link>
        )}
        {friendStatus && <FriendButton ownerId={owner.id} status={friendStatus} />}
        {block?.iBlocked && <span className="chip-caution">⛔ You blocked {owner.name}</span>}
      </header>

      <section>
        <h2 className="mb-4 text-2xl font-bold">Cats</h2>
        {cats.length === 0 ? (
          <p className="text-muted">No cats yet.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((c, i) => (
              <CatCard key={c.id} cat={c} index={i} />
            ))}
          </div>
        )}
      </section>

      {hosting.length > 0 && (
        <section>
          <h2 className="mb-4 text-2xl font-bold">Hosting</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {hosting.map((m, i) => (
              <MeetupCard key={m.id} meetup={m} index={i} />
            ))}
          </div>
        </section>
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
