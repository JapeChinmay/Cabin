import Link from "next/link";

export type TabItem = { key: string; label: string; href: string; count?: number };

/**
 * Page-level tabs as links: each tab has its own URL (shareable, works without JavaScript,
 * back button friendly), and the current one is marked with aria-current.
 */
export function Tabs({ items, current, label, size = "md" }: { items: TabItem[]; current: string; label: string; size?: "md" | "sm" }) {
  return (
    <nav aria-label={label} className={size === "sm" ? "flex flex-wrap gap-1.5" : "tabs"}>
      {items.map((t) => {
        const active = t.key === current;
        return (
          <Link
            key={t.key}
            href={t.href}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={
              size === "sm"
                ? `rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200 ${
                    active ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink hover:ring-ink/20"
                  }`
                : "tab"
            }
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && <span className="tab-count">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
