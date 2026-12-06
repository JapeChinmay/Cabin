import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CatForm } from "@/components/forms";
import { getCurrentOwner } from "@/lib/data";
import { TEMPERAMENTS } from "@/lib/db";

export const metadata: Metadata = { title: "Add a cat" };

export default function NewCatPage() {
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-bold">Add a cat</h1>
      <p className="mb-6 mt-1 text-bark/70">Help other owners know who they&apos;re meeting.</p>
      <Suspense fallback={<div className="card h-96 animate-pulse bg-bark/5" />}>
        <RequireOwner />
      </Suspense>
    </div>
  );
}

async function RequireOwner() {
  if (!(await getCurrentOwner())) redirect("/join");
  return <CatForm temperaments={TEMPERAMENTS} />;
}
