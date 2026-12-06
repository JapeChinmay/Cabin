import type { ReactNode } from "react";
import { CatGlyph } from "./CatGlyph";

/** Two-column layout for sign-in and sign-up: a friendly illustration beside the form. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2.5rem] bg-surface shadow-lift md:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-primary to-[#ff9a62] p-10 text-white md:flex">
        <div aria-hidden className="absolute -bottom-16 -right-16 h-64 w-64 rounded-full bg-white/15 blur-2xl" />
        <p className="font-display text-xl font-bold">Cabin</p>
        <CatGlyph className="mx-auto h-44 w-44 animate-float" />
        <p className="text-lg leading-relaxed text-white/90">
          Small meetups, calm cats, friendly humans. Add your cat and see who&apos;s nearby.
        </p>
      </aside>
      <div className="animate-fade-up p-8 sm:p-12">
        <h1 className="text-4xl font-extrabold">{title}</h1>
        <p className="mb-8 mt-2 text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
