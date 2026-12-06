/**
 * Field-level encryption for sensitive values stored in the database (like locations).
 *
 * - AES-256-GCM from Node's built-in crypto (OpenSSL): open source, audited, authenticated.
 * - A fresh random 96-bit IV for every value.
 * - "Associated data" ties each value to its row and column, so an encrypted value
 *   copied into another row fails to decrypt instead of leaking.
 * - Each value records which key encrypted it, so keys can be rotated:
 *   put the new key in CABIN_ENCRYPTION_KEY and the old one in CABIN_ENCRYPTION_OLD_KEYS.
 *
 * Stored format: "v1.<keyId>.<iv>.<tag>.<ciphertext>" (base64url parts).
 *
 * No Next.js imports, so scripts (like the seed) can use it too.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

type Key = { id: string; bytes: Buffer };

const keyId = (bytes: Buffer) => createHash("sha256").update(bytes).digest("base64url").slice(0, 8);

function parseKey(b64: string, name: string): Key {
  const bytes = Buffer.from(b64.trim(), "base64");
  if (bytes.length !== 32) throw new Error(`${name} must be 32 random bytes, base64-encoded.`);
  return { id: keyId(bytes), bytes };
}

/**
 * In production the key must come from the environment. In development we create one
 * in data/ (gitignored) so contributors don't need any setup.
 */
function devKey(): string {
  const file = path.join(path.dirname(process.env.CABIN_DB_PATH ?? path.join(process.cwd(), "data", "cabin.db")), "encryption.key");
  if (existsSync(file)) return readFileSync(file, "utf8");
  mkdirSync(path.dirname(file), { recursive: true });
  const key = randomBytes(32).toString("base64");
  writeFileSync(file, key, { mode: 0o600 });
  return key;
}

let cached: { current: Key; all: Map<string, Key> } | null = null;

function keys() {
  if (cached) return cached;
  const fromEnv = process.env.CABIN_ENCRYPTION_KEY;
  if (!fromEnv && process.env.NODE_ENV === "production") {
    throw new Error("CABIN_ENCRYPTION_KEY is not set. Generate one with: openssl rand -base64 32");
  }
  const current = parseKey(fromEnv || devKey(), "CABIN_ENCRYPTION_KEY");
  const all = new Map([[current.id, current]]);
  for (const old of (process.env.CABIN_ENCRYPTION_OLD_KEYS ?? "").split(",").filter((s) => s.trim())) {
    const k = parseKey(old, "CABIN_ENCRYPTION_OLD_KEYS");
    all.set(k.id, k);
  }
  cached = { current, all };
  return cached;
}

/** Encrypts `plaintext`. `context` must be unique to where it's stored, e.g. "owners.location:42". */
export function encryptField(plaintext: string, context: string): string {
  const { current } = keys();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", current.bytes, iv);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", current.id, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Decrypts a value from encryptField. Returns null if it's missing, tampered with, or from an unknown key. */
export function decryptField(stored: string | null | undefined, context: string): string | null {
  if (!stored) return null;
  const [version, id, iv, tag, ciphertext] = stored.split(".");
  const key = keys().all.get(id);
  if (version !== "v1" || !key || !iv || !tag || ciphertext === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key.bytes, Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** True when the value was encrypted with an old key and should be re-encrypted. */
export const needsReencrypt = (stored: string | null | undefined) => !!stored && stored.split(".")[1] !== keys().current.id;
