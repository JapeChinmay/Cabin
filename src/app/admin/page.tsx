import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SuspendForm } from "@/components/SuspendForm";
import { getCurrentOwner, getReports, getSuspendedOwners } from "@/lib/data";
import { moderatorRemoveLostPostAction } from "@/lib/post-actions";
import { REPORT_REASONS } from "@/lib/safety";
import {
  dismissReportAction,
  moderatorCancelMeetupAction,
  moderatorCloseLostAlertAction,
  moderatorRemoveCatAction,
  unsuspendOwnerAction,
} from "@/lib/safety-actions";
import type { Report } from "@/types";

export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

const TARGET_PATH: Record<Report["target_type"], string> = { owner: "/owners/", cat: "/cats/", meetup: "/meetups/", lost_cat: "/lost/", lost_post: "/lost/posts/" };

export default function AdminPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Moderators only</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Moderation</h1>
        <p className="mt-1 text-muted">Every action here is written to the moderation log.</p>
      </div>
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Queue />
      </Suspense>
    </div>
  );
}

async function Queue() {
  const viewer = await getCurrentOwner();
  // Don't reveal that the page exists to anyone else.
  if (!viewer?.is_admin) notFound();
  const [open, closed, suspended] = await Promise.all([getReports("open"), getReports("closed"), getSuspendedOwners()]);

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Open reports ({open.length})</h2>
        {open.length === 0 && <p className="card p-6 text-muted">Nothing to review. The cabin is calm. 😺</p>}
        {open.map((r) => (
          <article key={r.id} className="card space-y-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-lg font-bold">
                <span className="chip-caution mr-2">{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason}</span>
                {r.target_label ? (
                  <Link href={`${TARGET_PATH[r.target_type]}${r.target_id}`} className="hover:text-primary">
                    {r.target_type.replace("_", " ")}: {r.target_label}
                  </Link>
                ) : (
                  <span className="text-muted">{r.target_type.replace("_", " ")} (deleted)</span>
                )}
              </p>
              <span className="text-xs text-muted">
                {r.created_at} UTC · by {r.reporter_name ?? "deleted account"}
                {r.open_reports_on_target > 1 && <strong className="text-caution"> · {r.open_reports_on_target} open reports</strong>}
              </span>
            </div>
            {r.details && <p className="rounded-2xl bg-line/40 p-3 text-sm">“{r.details}”</p>}
            <div className="flex flex-wrap items-start gap-3">
              <form action={dismissReportAction.bind(null, r.id)}>
                <button className="btn-ghost py-1 text-xs">Dismiss</button>
              </form>
              {r.target_type === "meetup" && r.target_label && (
                <form action={moderatorCancelMeetupAction.bind(null, r.target_id)}>
                  <button className="btn-ghost py-1 text-xs">Cancel meetup</button>
                </form>
              )}
              {r.target_type === "lost_cat" && r.target_label && (
                <form action={moderatorCloseLostAlertAction.bind(null, r.target_id)}>
                  <button className="btn-ghost py-1 text-xs">Close alert</button>
                </form>
              )}
              {r.target_type === "lost_post" && r.target_label && (
                <form action={moderatorRemoveLostPostAction.bind(null, r.target_id)}>
                  <button className="btn-ghost py-1 text-xs">Remove post</button>
                </form>
              )}
              {r.target_type === "cat" && r.target_label && (
                <form action={moderatorRemoveCatAction.bind(null, r.target_id)}>
                  <button className="btn-ghost py-1 text-xs">Remove cat profile</button>
                </form>
              )}
              {r.target_owner_id !== null && r.target_owner_id !== viewer.id && !r.target_owner_suspended && (
                <SuspendForm ownerId={r.target_owner_id} name={r.target_type === "owner" ? (r.target_label ?? "owner") : "the owner"} />
              )}
              {r.target_owner_suspended && <span className="chip-caution">Owner suspended</span>}
            </div>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-bold">Suspended accounts</h2>
        {suspended.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <ul className="card divide-y divide-line p-0">
            {suspended.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  <strong>{o.name}</strong> <span className="text-muted">· since {o.suspended_at} UTC</span>
                </span>
                <form action={unsuspendOwnerAction.bind(null, o.id)}>
                  <button className="btn-ghost py-1 text-xs">Unsuspend</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <details className="card p-5">
          <summary className="cursor-pointer font-display font-bold">Recently closed reports ({closed.length})</summary>
          <ul className="mt-3 space-y-1 text-sm text-muted">
            {closed.map((r) => (
              <li key={r.id}>
                {r.status === "actioned" ? "✅" : "➖"} {r.target_type.replace("_", " ")} “{r.target_label ?? "deleted"}”,{" "}
                {REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
