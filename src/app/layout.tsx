import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { UserNav } from "@/components/UserNav";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Cabin — cat meetups", template: "%s · Cabin" },
  description: "An open-source place for cat owners to meet up with their cats.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-bark/10 bg-cream/80 backdrop-blur">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 px-5 py-4">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <span aria-hidden>🛖</span> Cabin
            </Link>
            <Link href="/meetups" className="text-sm font-medium hover:text-ember">
              Meetups
            </Link>
            <div className="ml-auto">
              <Suspense fallback={<span className="text-sm text-bark/50">…</span>}>
                <UserNav />
              </Suspense>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">{children}</main>
        <footer className="border-t border-bark/10 py-6 text-center text-xs text-bark/60">
          Cabin is open source.{" "}
          <a href="https://github.com/JapeChinmay/Cabin" className="underline hover:text-ember">
            Contribute on GitHub
          </a>
        </footer>
      </body>
    </html>
  );
}
