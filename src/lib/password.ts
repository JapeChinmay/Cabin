/**
 * Password hashing with Argon2id, the winner of the Password Hashing Competition and the
 * first choice in OWASP's guidance. Uses Node's built-in implementation (OpenSSL), so
 * there's no native add-on to install.
 *
 * Parameters follow RFC 9106's second recommended option (64 MiB, 3 passes, 4 lanes).
 * Hashes are stored in the standard PHC string format, so other tools can read them:
 *   $argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>
 *
 * Older accounts used scrypt. Those still verify, and are upgraded to Argon2id
 * the next time the owner signs in (see needsRehash).
 *
 * No Next.js imports, so scripts (like the seed) can use it too.
 */
import { argon2, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const PARAMS = { memory: 65536, passes: 3, parallelism: 4, tagLength: 32 } as const;

const b64 = (b: Buffer) => b.toString("base64").replace(/=+$/, "");

function argon2id(password: string, salt: Buffer, p: { memory: number; passes: number; parallelism: number; tagLength: number }) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2("argon2id", { message: password, nonce: salt, ...p }, (err, hash) => (err ? reject(err) : resolve(hash))),
  );
}

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await argon2id(password, salt, PARAMS);
  return `$argon2id$v=19$m=${PARAMS.memory},t=${PARAMS.passes},p=${PARAMS.parallelism}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;

  if (stored.startsWith("$argon2id$")) {
    const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(stored);
    if (!m) return false;
    const expected = Buffer.from(m[5], "base64");
    const actual = await argon2id(password, Buffer.from(m[4], "base64"), {
      memory: Number(m[1]),
      passes: Number(m[2]),
      parallelism: Number(m[3]),
      tagLength: expected.length,
    });
    return timingSafeEqual(actual, expected);
  }

  // Legacy: scrypt$<salt hex>$<hash hex>
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

/** True when a hash uses an older scheme or weaker settings than today's. */
export function needsRehash(stored: string) {
  return !stored.startsWith(`$argon2id$v=19$m=${PARAMS.memory},t=${PARAMS.passes},p=${PARAMS.parallelism}$`);
}

// A real hash to check against when an email isn't registered, so a wrong email takes as
// long as a wrong password and response times don't reveal who has an account.
let dummy: Promise<string> | null = null;
export async function burnPasswordCheck(password: string) {
  dummy ??= hashPassword(randomBytes(16).toString("hex"));
  await verifyPassword(password, await dummy);
}
