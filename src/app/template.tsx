/**
 * Re-mounts on every navigation (unlike the layout), so each page eases in.
 * Short and subtle on purpose, and turned off for people who prefer reduced motion.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page">{children}</div>;
}
