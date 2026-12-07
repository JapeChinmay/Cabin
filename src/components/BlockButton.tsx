import { blockOwnerAction, unblockOwnerAction } from "@/lib/safety-actions";

/** Block or unblock another owner. Plain forms, so they work without JavaScript. */
export function BlockButton({ ownerId, blocked, name }: { ownerId: number; blocked: boolean; name: string }) {
  if (blocked) {
    return (
      <form action={unblockOwnerAction.bind(null, ownerId)}>
        <button className="text-xs font-semibold text-muted hover:text-primary">Unblock {name}</button>
      </form>
    );
  }
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-semibold text-muted hover:text-caution">⛔ Block</summary>
      <form action={blockOwnerAction.bind(null, ownerId)} className="mt-2 max-w-xs space-y-2 rounded-2xl border border-line p-3">
        <p className="text-muted">
          You won&apos;t see each other nearby or in lost cat alerts, any friendship ends, and they can&apos;t join meetups you
          host. They aren&apos;t told.
        </p>
        <button className="btn py-1 text-xs">Block {name}</button>
      </form>
    </details>
  );
}
