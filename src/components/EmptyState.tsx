import Link from "next/link";
import type { ReactNode } from "react";

type Action = { href: string; label: string };

/**
 * One look for every "nothing here yet" moment: what's missing, why, and the one thing to do
 * next. A blank box reads as broken; a next step turns an empty page into a start.
 */
export function EmptyState({
  icon,
  title,
  children,
  action,
  secondary,
  heading: Heading = "h2",
  compact = false,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: Action;
  secondary?: Action;
  heading?: "h2" | "h3";
  compact?: boolean;
}) {
  return (
    <div
      className={`card flex animate-fade-up flex-col items-center text-center ${
        compact ? "gap-2 px-6 py-8" : "gap-3 border-2 border-dashed border-line px-6 py-12 sm:py-14"
      }`}
    >
      <span
        aria-hidden
        className={`flex items-center justify-center rounded-full bg-primary-soft ${compact ? "h-12 w-12 text-2xl" : "mb-1 h-16 w-16 text-3xl"}`}
      >
        {icon}
      </span>
      <Heading className={compact ? "text-lg font-bold" : "text-xl font-bold sm:text-2xl"}>{title}</Heading>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
      {(action || secondary) && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {action && (
            <Link href={action.href} className={compact ? "btn btn-sm" : "btn"}>
              {action.label}
            </Link>
          )}
          {secondary && (
            <Link href={secondary.href} className={compact ? "btn-quiet btn-sm" : "btn-quiet"}>
              {secondary.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
