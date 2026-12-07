import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { SignedOutOnly } from "@/components/SignedOutOnly";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { SignInForm } from "@/components/forms";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't set up on this server yet.",
  google_cancelled: "Google sign-in was cancelled.",
  google_state: "That sign-in link expired. Please try again.",
  google_failed: "We couldn't reach Google. Please try again.",
  email_in_use:
    "An account with that email already exists. Sign in with your email and password instead.",
};

export default function SignInPage({ searchParams }: PageProps<"/signin">) {
  return (
    <SignedOutOnly>
      <AuthShell
        title="Welcome back"
        subtitle="Sign in to see your cats and meetups."
      >
        <div className="space-y-5">
          <Suspense>
            <ErrorBanner searchParams={searchParams} />
          </Suspense>
          <GoogleButton />
          <OrDivider />
          <SignInForm />
        </div>
      </AuthShell>
    </SignedOutOnly>
  );
}

async function ErrorBanner({
  searchParams,
}: {
  searchParams: PageProps<"/signin">["searchParams"];
}) {
  const code = (await searchParams).error;
  const message = typeof code === "string" ? ERRORS[code] : undefined;
  if (!message) return null;
  return (
    <p
      role="alert"
      className="animate-fade-up rounded-2xl bg-caution-soft px-4 py-3 text-sm font-medium text-caution"
    >
      {message}
    </p>
  );
}
