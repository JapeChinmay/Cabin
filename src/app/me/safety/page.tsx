import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getBlockedOwners, getCurrentOwner } from "@/lib/data";
import { unblockOwnerAction } from "@/lib/safety-actions";

export const metadata: Metadata = { title: "Blocked people" };

export default function SafetyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/me" className="text-sm font-semibold text-muted transition hover:text-primary">
        ← My cabin
      </Link>
      <div>
        <p className="eyebrow">Safety</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Blocked people</h1>
        <p className="mt-1 text-muted">
          People you block can&apos;t see you nearby or in lost cat alerts, can&apos;t send you friend requests and can&apos;t
          join meetups you host. They aren&apos;t told.
        </p>
      </div>
      <Suspense fallback={<div className="skeleton h-40" />}>
        <Blocked />
      </Suspense>
    </div>
  );
}

async function Blocked() {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  const blocked = await getBlockedOwners(owner.id);
  if (blocked.length === 0) return <p className="card p-6 text-muted">You haven&apos;t blocked anyone. Purrfectly peaceful. 😺</p>;
  return (
    <ul className="card divide-y divide-line p-0">
      {blocked.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3">
          <span>
            <span className="font-semibold">{b.name}</span>
            {b.city && <span className="text-sm text-muted"> · {b.city}</span>}
          </span>
          <form action={unblockOwnerAction.bind(null, b.id)}>
            <button className="btn-ghost py-1 text-xs">Unblock</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
