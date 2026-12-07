import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { SignedOutOnly } from "@/components/SignedOutOnly";
import { ForgotPasswordForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <SignedOutOnly>
      <AuthShell
        title="Forgot your password?"
        subtitle="It happens to the best of us. We'll email you a link to set a new one."
      >
        <ForgotPasswordForm />
      </AuthShell>
    </SignedOutOnly>
  );
}
