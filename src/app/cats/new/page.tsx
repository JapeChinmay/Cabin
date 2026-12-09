import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CatForm } from "@/components/forms";
import { getCurrentOwner } from "@/lib/data";

export const metadata: Metadata = { title: "Add a cat" };

export default function NewCatPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <p className="eyebrow">New cat</p>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Add your cat</h1>
      <p className="mb-6 mt-1 text-muted">
        Help other owners know who they&apos;re meeting, and help Cabin flag meetups that may not suit your cat.
      </p>
      <Suspense fallback={<div className="skeleton h-96" />}>
        <RequireOwner />
      </Suspense>
    </div>
  );
}

async function RequireOwner() {
  if (!(await getCurrentOwner())) redirect("/signin");
  return <CatForm />;
}
