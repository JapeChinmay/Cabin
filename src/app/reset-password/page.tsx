import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { ResetPasswordForm } from "@/components/account-forms";
import { peekEmailToken } from "@/lib/tokens";

// "same-origin" keeps the token out of requests to other sites. ("no-referrer" would make the
// browser send Origin: null, which fails the Server Actions CSRF check.)
export const metadata: Metadata = { title: "Set a new password", referrer: "same-origin" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthShell title="Set a new password" subtitle="Choose something you don't use anywhere else.">
      <Suspense fallback={<div className="skeleton h-40" />}>
        <Reset searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Reset({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw.slice(0, 100) : "";
  await connection();
  if (!token || !peekEmailToken(token, "reset")) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-2xl bg-caution-soft px-4 py-3 text-sm font-medium text-caution">
          This link has expired or was already used. Links work for 1 hour.
        </p>
        <Link href="/forgot-password" className="btn w-full">
          Get a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
