import Link from "next/link";
import { CatGlyph } from "@/components/CatGlyph";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md animate-fade-up flex-col items-center gap-4 py-16 text-center">
      <span className="flex h-28 w-28 items-center justify-center rounded-full bg-primary-soft text-primary">
        <CatGlyph className="h-16 w-16 animate-float" />
      </span>
      <h1 className="text-3xl font-extrabold sm:text-4xl">Hiss! This page wandered off</h1>
      <p className="text-muted">Like most cats, it isn&apos;t where you expected. It may have been removed.</p>
      <Link href="/" className="btn">
        Back home
      </Link>
    </div>
  );
}
