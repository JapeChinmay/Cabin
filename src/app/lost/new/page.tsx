import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LostAlertForm } from "@/components/lost-forms";
import { getCatsForOwner, getCurrentOwner, getOwnerLocation, nowLocal } from "@/lib/data";

export const metadata: Metadata = { title: "Report a lost cat" };

export default function NewLostPage({ searchParams }: PageProps<"/lost/new">) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="eyebrow text-caution">Lost cat alert</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Let&apos;s find them 💛</h1>
        <p className="mt-1 text-muted">
          We&apos;ll email Cabin members within about 10 km who asked for alerts, and show it on the lost cats map.
        </p>
      </div>
      <Suspense fallback={<div className="skeleton h-96" />}>
        <Form searchParams={searchParams} />
      </Suspense>
      <section className="card space-y-2 text-sm">
        <h2 className="font-display text-lg font-bold">While you wait</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Search close to home first, quietly, at dawn and dusk. Indoor cats usually hide within a few houses.</li>
          <li>Put their litter tray and a worn piece of your clothing outside your door.</li>
          <li>Ask neighbours to check sheds and garages, and call local vets and shelters with their microchip number.</li>
        </ul>
        <p>
          More tips in the <Link href="/guide" className="link">cat care guide</Link>.
        </p>
      </section>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/lost/new">["searchParams"] }) {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  if (!owner.email_verified_at) redirect("/me?verify=1");
  const [cats, near] = await Promise.all([getCatsForOwner(owner.id), getOwnerLocation(owner.id)]);
  if (cats.length === 0) {
    return (
      <p className="card p-6">
        Add your cat&apos;s profile first, so neighbours know who to look for.{" "}
        <Link href="/cats/new" className="link">Add a cat</Link>
      </p>
    );
  }
  const requested = Number((await searchParams).cat);
  return (
    <LostAlertForm
      cats={cats.map((c) => ({ id: c.id, name: c.name }))}
      defaultCat={cats.some((c) => c.id === requested) ? requested : undefined}
      near={near}
      now={nowLocal()}
    />
  );
}
