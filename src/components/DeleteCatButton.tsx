"use client";

import { useState, useTransition } from "react";
import { deleteCatAction } from "@/lib/actions";

/** Two-step delete: the first click asks for confirmation. */
export function DeleteCatButton({ catId, name }: { catId: number; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="btn-ghost text-caution">
        Remove {name}
      </button>
    );
  }
  return (
    <div className="flex animate-pop items-center gap-2">
      <button type="button" onClick={() => setConfirming(false)} className="btn-ghost" disabled={pending}>
        Keep
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => deleteCatAction(catId))}
        className="btn bg-caution shadow-none hover:bg-caution/90"
      >
        {pending ? "Removing…" : "Yes, remove"}
      </button>
    </div>
  );
}
