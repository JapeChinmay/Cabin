import Link from "next/link";
import { OwnerAvatar, shortCats } from "@/components/avatar/OwnerAvatar";
import { FriendButton } from "@/components/FriendButton";
import type { CommonGround as Ground, FriendEntry, FriendStatus } from "@/types";
import { CommonGround } from "./CommonGround";

/** One person in a friends list: who they are, the right friend button, and what you share (if given). */
export function PersonRow({ person, status, ground }: { person: FriendEntry; status: FriendStatus; ground?: Ground }) {
  return (
    <li className="card peek-host space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-end gap-3">
          <OwnerAvatar id={person.id} name={person.name} cats={person.cats} size="lg" />
          <div className="min-w-0 pb-0.5">
            <Link href={`/owners/${person.id}`} className="font-display font-bold hover:text-primary">
              {person.name}
            </Link>
            <p className="truncate text-xs text-muted">
              {[person.city, person.cats.length ? `🐱 ${shortCats(person.cats)}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <FriendButton ownerId={person.id} status={status} compact />
      </div>
      {ground && <CommonGround ground={ground} them={person.name} incoming={status === "received"} />}
    </li>
  );
}
