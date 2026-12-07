/** Shared by the report form (client) and the server. */
export const REPORT_REASONS = {
  unsafe: "Unsafe meetup or behaviour",
  harassment: "Harassment or bullying",
  animal_welfare: "Animal welfare concern",
  fake: "Fake profile or scam",
  spam: "Spam or advertising",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const REPORT_TARGETS = ["owner", "cat", "meetup", "lost_cat", "lost_post"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

/** Short safety tips shown on meetup pages. Kept general and practical. */
export const MEETUP_SAFETY_TIPS = [
  "Meet somewhere public the first time, and tell a friend where you're going.",
  "Keep your cat in a secure carrier or on a harness. Never let cats loose together.",
  "Check vaccinations and parasite treatment are up to date before you go.",
  "Watch for stress (flat ears, hiding, hissing) and leave early if needed.",
  "Anyone making you uncomfortable? Leave, then block or report them.",
];
