import { acceptFriendRequestAction, removeFriendAction, sendFriendRequestAction } from "@/lib/actions";
import type { FriendStatus } from "@/lib/data";

/** The right friend button for the viewer's relationship with `ownerId`. Plain forms, so they work without JavaScript. */
export function FriendButton({ ownerId, status, compact = false }: { ownerId: number; status: FriendStatus; compact?: boolean }) {
  const size = compact ? "py-1.5 text-sm" : "";
  if (status === "friends") {
    return (
      <div className="flex items-center gap-2">
        <span className="chip-lavender">💜 Friends</span>
        <form action={removeFriendAction.bind(null, ownerId)}>
          <button className="text-xs text-muted hover:text-primary">Unfriend</button>
        </form>
      </div>
    );
  }
  if (status === "received") {
    return (
      <div className="flex items-center gap-2">
        <form action={acceptFriendRequestAction.bind(null, ownerId)}>
          <button className={`btn ${size}`}>Accept friend request</button>
        </form>
        <form action={removeFriendAction.bind(null, ownerId)}>
          <button className="text-xs text-muted hover:text-primary">Decline</button>
        </form>
      </div>
    );
  }
  if (status === "sent") {
    return (
      <div className="flex items-center gap-2">
        <span className="chip">⏳ Request sent</span>
        <form action={removeFriendAction.bind(null, ownerId)}>
          <button className="text-xs text-muted hover:text-primary">Cancel</button>
        </form>
      </div>
    );
  }
  return (
    <form action={sendFriendRequestAction.bind(null, ownerId)}>
      <button className={`btn-ghost ${size}`}>+ Add friend</button>
    </form>
  );
}
