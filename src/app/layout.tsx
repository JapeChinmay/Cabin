import type { Metadata } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { CatGlyph } from "@/components/CatGlyph";
import { PixelCats } from "@/components/pixel-cats/PixelCats";
import { UserNav } from "@/components/UserNav";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Cabin · cat meetups", template: "%s · Cabin" },
  description: "An open-source place for cat owners to plan small, calm meetups with their cats.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/80 backdrop-blur-lg">
          <nav className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-3 [scrollbar-width:none] sm:gap-6 sm:px-5">
            <Link href="/" className="group flex shrink-0 items-center gap-2" aria-label="Cabin home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-[0_6px_14px_-6px_rgb(255_111_79/0.7)] transition group-hover:animate-wiggle">
                <CatGlyph className="h-6 w-6" />
              </span>
              <span className="hidden font-display text-xl font-bold tracking-tight sm:inline">Cabin</span>
            </Link>
            <Link href="/meetups" className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-primary-soft hover:text-primary">
              Meetups
            </Link>
            <Link href="/guide" className="rounded-full sm:-ml-4 px-3 py-1.5 text-sm font-semibold text-muted transition hover:bg-primary-soft hover:text-primary">
              Cat care
            </Link>
            <div className="ml-auto shrink-0">
              <Suspense fallback={<span className="skeleton block h-9 w-28 rounded-full" />}>
                <UserNav />
              </Suspense>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:py-14">{children}</main>
        <PixelCats />
        <footer className="border-t border-line/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-6 text-sm text-muted">
            <span>Made with care for cats and their humans. Open source.</span>
            <a href="https://github.com/JapeChinmay/Cabin" className="link">
              Contribute on GitHub
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
