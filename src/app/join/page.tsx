import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { GoogleButton, OrDivider } from "@/components/GoogleButton";
import { SignUpForm } from "@/components/forms";

export const metadata: Metadata = { title: "Create an account" };

export default function JoinPage() {
  return (
    <AuthShell title="Join Cabin" subtitle="Create your account, then add your cats. It only takes a minute.">
      <div className="space-y-5">
        <GoogleButton />
        <OrDivider />
        <SignUpForm />
      </div>
    </AuthShell>
  );
}
