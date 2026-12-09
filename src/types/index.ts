/**
 * Cabin's shared TypeScript types, in one place. Import them with
 * `import type { Cat, LostPost } from "@/types"` (or "../types" inside src/lib).
 *
 * Only types live here, no runtime code, so any file (server, client, worker) can use them.
 * A few types are worked out from runtime lists (TRAIT_KEYS, REPORT_TARGETS…), so the list
 * stays the single source of truth.
 */
export type * from "./auth";
export type * from "./cat";
export type * from "./email";
export type * from "./forms";
export type * from "./geo";
export type * from "./lost";
export type * from "./meetup";
export type * from "./owner";
export type * from "./safety";
export type * from "./search";
