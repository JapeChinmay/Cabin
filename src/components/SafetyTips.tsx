import Link from "next/link";
import { MEETUP_SAFETY_TIPS } from "@/lib/safety";

/** Practical safety tips for meeting other cat people. */
export function SafetyTips({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <details className="rounded-2xl border border-line p-3 text-sm">
        <summary className="cursor-pointer font-semibold">🛡️ Safety tips for hosts and guests</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          {MEETUP_SAFETY_TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>
    );
  }
  return (
    <section className="card space-y-2 p-5" aria-labelledby="safety-tips">
      <h2 id="safety-tips" className="font-display text-lg font-bold">🛡️ Stay safe, stay pawsitive</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        {MEETUP_SAFETY_TIPS.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        New to meetups? Read the <Link href="/guide" className="link">cat care guide</Link> first.
      </p>
    </section>
  );
}
