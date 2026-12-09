import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { CatGlyph } from "@/components/CatGlyph";
import { PixelCats } from "@/components/pixel-cats/PixelCats";
import { SearchPanel } from "@/components/search/SearchPanel";
import { HeaderSearch, MainNav, MobileTabBar, UserNav } from "@/components/UserNav";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Cabin · cat meetups", template: "%s · Cabin" },
  description: "An open-source place for cat owners to plan small, calm meetups with their cats.",
};

// "cover" lets the phone tab bar sit behind the home indicator, padded by the safe area.
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#fffaf5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${jakarta.variable} ${bricolage.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip font-sans">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-canvas/80 backdrop-blur-lg">
          <div className="mx-auto flex max-w-6xl items-center gap-2 whitespace-nowrap px-4 py-2.5 sm:gap-4 sm:px-5">
            <Link href="/" className="group flex shrink-0 items-center gap-2" aria-label="Cabin home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-[0_6px_14px_-6px_rgb(255_111_79/0.7)] transition group-hover:animate-wiggle">
                <CatGlyph className="h-6 w-6" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight">Cabin</span>
            </Link>
            <Suspense fallback={null}>
              <MainNav />
            </Suspense>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <Suspense fallback={<SearchPanel signedIn={false} />}>
                <HeaderSearch />
              </Suspense>
              <Suspense fallback={<span className="skeleton block h-9 w-9 rounded-full" />}>
                <UserNav />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-5 sm:py-12">{children}</main>
        <PixelCats />
        <footer className="border-t border-line/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-6 text-sm text-muted">
            <span>Made with care for cats and their humans. Open source.</span>
            <span className="flex items-center gap-4">
              <Link href="/guide" className="link">
                Cat care guide
              </Link>
              <a href="https://github.com/JapeChinmay/Cabin" className="link">
                Contribute on GitHub
              </a>
            </span>
          </div>
        </footer>
        <Suspense fallback={null}>
          <MobileTabBar />
        </Suspense>
      </body>
    </html>
  );
}
