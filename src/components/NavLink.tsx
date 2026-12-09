"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

type Props = { href: string; children: React.ReactNode; badge?: React.ReactNode; className?: string };

/**
 * A header link that knows when it's the current section, for the highlight and screen readers.
 * The path is only known at request time, so the plain link is prerendered and the highlight
 * streams in (Cache Components needs `usePathname` inside Suspense).
 */
export function NavLink(props: Props) {
  return (
    <Suspense fallback={<NavLinkView {...props} active={false} />}>
      <ActiveNavLink {...props} />
    </Suspense>
  );
}

function ActiveNavLink(props: Props) {
  const path = usePathname();
  return <NavLinkView {...props} active={path === props.href || path.startsWith(`${props.href}/`)} />;
}

function NavLinkView({ href, children, badge, active, className = "" }: Props & { active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`${className} relative shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors duration-200 ${
        active ? "bg-primary-soft text-primary" : "text-muted hover:bg-line/50 hover:text-ink"
      }`}
    >
      {children}
      {badge}
    </Link>
  );
}
