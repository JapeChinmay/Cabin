"use client";

import Link from "next/link";
import type { CatRef } from "@/types";
import { CatAvatar } from "../CatGlyph";
import { Dialog } from "../Dialog";
import { OwnerAvatar, type AvatarSize } from "./OwnerAvatar";

/**
 * The avatar on a profile. Tapping it (or its "+N") opens a panel with every one of their cats,
 * so the ones that don't fit on the avatar are a tap away. With no cats it's a plain avatar.
 */
export function CrewAvatar({
  id,
  name,
  avatarUrl,
  cats = [],
  size,
  isMe = false,
}: {
  id: number;
  name: string;
  avatarUrl?: string | null;
  cats?: CatRef[];
  size: AvatarSize;
  isMe?: boolean;
}) {
  const avatar = <OwnerAvatar id={id} name={name} avatarUrl={avatarUrl} cats={cats} size={size} />;
  if (!cats.length) return avatar;

  const count = `${cats.length} ${cats.length === 1 ? "cat" : "cats"}`;
  return (
    <Dialog
      sheet
      trigger={avatar}
      triggerLabel={isMe ? `See your ${count}` : `See ${name}'s ${count}`}
      triggerClassName="shrink-0 cursor-pointer rounded-3xl transition-transform duration-200 active:scale-95"
      title={isMe ? "Your crew" : `${name}'s crew`}
      description={count}
    >
      {(close) => (
        <ul className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <li key={c.id} className="max-w-full">
              <Link
                href={`/cats/${c.id}`}
                onClick={close}
                className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-4 text-sm font-semibold transition hover:border-ink/20 hover:text-primary"
              >
                <CatAvatar id={c.id} size="sm" />
                <span className="truncate">{c.name}</span>
                {c.missing && <span className="shrink-0 font-bold text-caution">· missing</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
