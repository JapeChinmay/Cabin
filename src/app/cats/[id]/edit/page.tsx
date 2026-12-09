import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { DeleteCatButton } from "@/components/DeleteCatButton";
import { CatForm } from "@/components/forms";
import { getCat, getCurrentOwner } from "@/lib/data";
import { TRAIT_KEYS } from "@/lib/db";
import type { CatFormValues } from "@/types";

export const metadata: Metadata = { title: "Edit cat" };

export default function EditCatPage({ params }: PageProps<"/cats/[id]/edit">) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<div className="skeleton h-96" />}>
        <EditCat params={params} />
      </Suspense>
    </div>
  );
}

async function EditCat({ params }: { params: PageProps<"/cats/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  const cat = await getCat(id);
  if (!cat) notFound();
  if (cat.owner_id !== owner.id) redirect(`/cats/${id}`); // only the owner can edit

  const initial: CatFormValues = {
    name: cat.name,
    breed: cat.breed,
    age_years: cat.age_years == null ? "" : String(cat.age_years),
    notes: cat.notes,
    vaccinated_on: cat.vaccinated_on ?? "",
  };
  for (const k of TRAIT_KEYS) initial[k] = cat[k] == null ? "" : String(cat[k]);

  return (
    <>
      <Link href={`/cats/${cat.id}`} className="text-sm font-semibold text-muted transition hover:text-primary">
        ← Back to {cat.name}
      </Link>
      <p className="eyebrow mt-4">Edit cat</p>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Update {cat.name}&apos;s profile</h1>
      <p className="mb-6 mt-1 text-muted">Cats change. Keep their profile up to date so other owners know what to expect.</p>
      <CatForm catId={cat.id} initial={initial} />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-dashed border-line p-5">
        <div>
          <p className="font-semibold">Remove {cat.name}</p>
          <p className="text-sm text-muted">Deletes this profile and cancels {cat.name}&apos;s meetup RSVPs.</p>
        </div>
        <DeleteCatButton catId={cat.id} name={cat.name} />
      </div>
    </>
  );
}
