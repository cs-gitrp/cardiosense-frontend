/**
 * Sync across devices without the server being able to read anything: a recovery key made in the browser (32 random
 * bytes, shown once as a grouped code and a QR), turned into an AES-GCM key with HKDF and the account's id. Each reading
 * travels as a one-reading My heart export file, gzipped and sealed, so the other device opens it with the same import
 * that already checks every reading and every picture. The server only ever stores base64url ciphertext.
 */
import { fromBase64Url, through, toBase64Url } from "@/lib/share/share";
import type { ExportFile } from "@/lib/keep/types";

export const KEY_BYTES = 32;
const ALPH = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";          // Crockford base32: no I, L, O or U to misread
const INFO = new TextEncoder().encode("cardiosense-sync-v1");
const AAD = new TextEncoder().encode("cardiosense-sync-1");
/** The server's limit per stored reading (GET /v1/readings/status max_bytes); a sealed one must stay under it. */
export const MAX_SEALED = 2_800_000;

export const newRecoveryKey = (): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(KEY_BYTES));

function toB32(b: Uint8Array): string {
  let bits = 0, val = 0, out = "";
  for (let i = 0; i < b.length; i++) { val = ((val << 8) | b[i]) & 0xffff; bits += 8; while (bits >= 5) { out += ALPH[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += ALPH[(val << (5 - bits)) & 31];
  return out;
}
function fromB32(s: string, n: number): Uint8Array<ArrayBuffer> | null {
  let bits = 0, val = 0;
  const out = new Uint8Array(n);
  let i = 0;
  for (let k = 0; k < s.length; k++) {
    const v = ALPH.indexOf(s[k]);
    if (v < 0) return null;
    val = ((val << 5) | v) & 0xffff; bits += 5;
    if (bits >= 8) { if (i < n) out[i++] = (val >>> (bits - 8)) & 255; bits -= 8; }
  }
  return i === n ? out : null;
}
const check = async (b: Uint8Array<ArrayBuffer>) => toB32(new Uint8Array(await crypto.subtle.digest("SHA-256", b)).subarray(0, 3)).slice(0, 4);

/** The key as people see it: 52 characters of key and 4 of checksum, in groups of four. */
export async function formatKey(b: Uint8Array<ArrayBuffer>): Promise<string> {
  return (toB32(b) + (await check(b))).match(/.{1,4}/g)!.join("-");
}

/** A typed or scanned key back to its bytes, forgiving case, spaces, dashes and the letters people confuse
 *  (O for 0, I and L for 1); null when it is the wrong length or a character was mistyped (the checksum says so). */
export async function parseKey(text: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const s = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 56) return null;
  const b = fromB32(s.slice(0, 52), KEY_BYTES);
  return b && (await check(b)) === s.slice(52) ? b : null;
}

/** The key that seals readings for this account: HKDF-SHA256 over the recovery key, salted with the account id. */
export async function syncKey(recovery: Uint8Array<ArrayBuffer>, accountId: string, use: KeyUsage[] = ["encrypt", "decrypt"]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", recovery, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode(accountId), info: INFO }, base, { name: "AES-GCM", length: 256 }, false, use);
}

/** One reading (as a one-reading export file) to the ciphertext the server keeps. */
export async function sealFile(file: ExportFile, key: CryptoKey): Promise<string> {
  const body = new TextEncoder().encode(JSON.stringify(file));
  const packed = typeof CompressionStream !== "undefined" ? await through(body, new CompressionStream("gzip")) : body;
  const plain = new Uint8Array(packed.length + 1);
  plain[0] = packed === body ? 0 : 1;
  plain.set(packed, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, key, plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return toBase64Url(out);
}

export class WrongKey extends Error { constructor() { super("This recovery key does not open these readings."); } }

/** Ciphertext back to the export file; WrongKey when the key (or the account) is not the one that sealed it. */
export async function openFile(data: string, key: CryptoKey): Promise<unknown> {
  let plain: Uint8Array<ArrayBuffer>;
  try {
    const b = fromBase64Url(data);
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12), additionalData: AAD }, key, b.subarray(12)));
  } catch { throw new WrongKey(); }
  const body = plain.subarray(1);
  return JSON.parse(new TextDecoder().decode(plain[0] === 1 ? await through(body, new DecompressionStream("gzip"), 40_000_000) : body));
}
