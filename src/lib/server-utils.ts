import "server-only";
import { redirect } from "next/navigation";
import { db, getCurrentOwner } from "./data";
import type { CurrentOwner } from "../types";

/** Reads a trimmed, length-capped string from a form. */
export function text(form: FormData, key: string, max = 200) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

export async function requireOwner(): Promise<CurrentOwner> {
  const owner = await getCurrentOwner();
  if (!owner) redirect("/signin");
  return owner;
}

/** Some actions (hosting, friend requests, lost cat alerts) need a verified email, to keep out throwaway accounts. */
export async function requireVerified(): Promise<CurrentOwner> {
  const owner = await requireOwner();
  if (!owner.email_verified_at) redirect("/me?verify=1");
  return owner;
}

export async function requireAdmin(): Promise<CurrentOwner> {
  const owner = await requireOwner();
  if (!owner.is_admin) redirect("/");
  return owner;
}

/** Runs `fn` in a transaction. BEGIN IMMEDIATE takes the write lock up front, so reads inside see a stable state. */
export function transaction<T>(fn: () => T): T {
  const conn = db();
  conn.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    conn.exec("COMMIT");
    return result;
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}
