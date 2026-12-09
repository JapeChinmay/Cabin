import type { REPORT_REASONS, REPORT_TARGETS } from "../lib/safety";

export type ReportReason = keyof typeof REPORT_REASONS;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

/** A report in the moderation queue, with enough context to act on it. */
export type Report = {
  id: number;
  reporter_id: number | null;
  reporter_name: string | null;
  target_type: ReportTarget;
  target_id: number;
  reason: string;
  details: string;
  status: string;
  created_at: string;
  target_label: string | null;
  target_owner_id: number | null;
  target_owner_suspended: string | null;
  open_reports_on_target: number;
};
