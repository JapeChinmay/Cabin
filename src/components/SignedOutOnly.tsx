import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { getCurrentOwner } from "@/lib/data";

/**
 * For pages only signed-out visitors need (sign in, join, forgot password):
 * a signed-in owner is sent to their profile instead of seeing the form.
 */
export function SignedOutOnly({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="skeleton mx-auto h-96 max-w-5xl rounded-[2.5rem]" />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: ReactNode }) {
  if (await getCurrentOwner()) redirect("/me");
  return <>{children}</>;
}
