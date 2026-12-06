import type { Metadata } from "next";
import { JoinForm } from "@/components/forms";

export const metadata: Metadata = { title: "Join" };

export default function JoinPage() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-bold">Join Cabin</h1>
      <p className="mb-6 mt-1 text-bark/70">
        Create a profile on this device. Next you&apos;ll add your cat, then you can RSVP to meetups.
      </p>
      <JoinForm />
    </div>
  );
}
