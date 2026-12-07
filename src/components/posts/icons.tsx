/** Small line icons for post actions. 20px, inherit colour, hidden from screen readers. */
type P = { className?: string };
const base = "h-[18px] w-[18px] shrink-0";

export const ReplyIcon = ({ className = "" }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`${base} ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
    <path d="M4 11.5C4 7.4 7.6 4.5 12 4.5s8 2.9 8 7-3.6 7-8 7c-1 0-2-.15-2.9-.43L5 19.5l1.1-3.3C4.8 15 4 13.3 4 11.5Z" />
  </svg>
);

export const HeartIcon = ({ className = "", filled = false }: P & { filled?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`${base} ${className}`} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
    <path d="M12 20s-7.5-4.6-7.5-10.2C4.5 7 6.6 5 9 5c1.4 0 2.4.6 3 1.6.6-1 1.6-1.6 3-1.6 2.4 0 4.5 2 4.5 4.8C19.5 15.4 12 20 12 20Z" />
  </svg>
);

export const ShareIcon = ({ className = "" }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`${base} ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

export const MoreIcon = ({ className = "" }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`${base} ${className}`} fill="currentColor">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

export const PinIcon = ({ className = "" }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);

export const EyeIcon = ({ className = "" }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`h-4 w-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);
