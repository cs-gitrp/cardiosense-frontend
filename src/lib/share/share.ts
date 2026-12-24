/**
 * Share links. The reading is compressed and encrypted here (AES-256-GCM) with a key made up for this one link. The key
 * is only in the link, after the "#", which browsers never send to a server: the server keeps bytes it cannot read.
 * It also gets the hash of a token made up here; the token itself, kept in this browser, is what stops the link.
 * Backend: api/shares.py. Nothing is sent until the person presses the button that makes the link.
 */
import { ApiError, request, type RequestOptions } from "@/lib/cardiosense/client";
import type { Analysis } from "@/lib/cardiosense/types";
import { cleanNote, looksLikeAnalysis } from "@/lib/keep/store";
import type { SymptomNote } from "@/lib/keep/types";

export const DAYS = [1, 7, 30] as const;
export type ShareFor = "doctor" | "family";
const KIND = "cardiosense-share", VERSION = 1;
const AAD = new TextEncoder().encode(`${KIND}-${VERSION}`);
const MAX_OPEN_BYTES = 30_000_000; // unpacked; a reading is under 2 MB, so more is not one

/** What a link carries. No file name, no profile name: either can hold a person's name. */
export interface SharedReading {
  analysis: Analysis;
  recordedAt: string | null;
  note: SymptomNote | null;
  sharedAt: string;
}

/** A link this browser made: kept so it can be shown again and stopped. */
export interface MyShare { id: string; key: string; token: string; expiresAt: string; readingId: string | null; for: ShareFor }

export type OpenProblem = "incomplete" | "gone" | "unreadable";
export class OpenError extends Error { constructor(public problem: OpenProblem) { super(problem); } }

export function toBase64Url(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...Array.from(b.subarray(i, i + 0x8000)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function fromBase64Url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function through(bytes: Uint8Array<ArrayBuffer>, stream: GenericTransformStream, max = Infinity): Promise<Uint8Array<ArrayBuffer>> {
  const w = stream.writable.getWriter();
  void w.write(bytes).then(() => w.close()).catch(() => undefined);
  const r = stream.readable.getReader(), parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) { void r.cancel(); throw new OpenError("unreadable"); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const aes = (key: Uint8Array<ArrayBuffer>, use: "encrypt" | "decrypt") => crypto.subtle.importKey("raw", key, "AES-GCM", false, [use]);

/** The picture, the search index of the map and other extras stay behind: only the reading travels. */
function lean(a: Analysis): Analysis {
  const copy = { ...(a as Analysis & Record<string, unknown>) };
  delete copy.timings;
  return copy;
}

export async function seal(r: Omit<SharedReading, "sharedAt">, key: Uint8Array<ArrayBuffer>, now = new Date()): Promise<string> {
  const body = new TextEncoder().encode(JSON.stringify({ kind: KIND, v: VERSION, ...r, analysis: lean(r.analysis), sharedAt: now.toISOString() }));
  const zip = typeof CompressionStream !== "undefined";
  const packed = zip ? await through(body, new CompressionStream("gzip")) : body;
  const plain = new Uint8Array(packed.length + 1);
  plain[0] = zip ? 1 : 0;
  plain.set(packed, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, await aes(key, "encrypt"), plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return toBase64Url(out);
}

/** Links come from anyone: only https addresses survive inside a shared reading, whatever it claims to cite. */
function onlySafeLinks(x: unknown): unknown {
  if (Array.isArray(x)) return x.length && typeof x[0] === "number" ? x : x.map(onlySafeLinks);
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => !(/^(url|href|src|link)$/i.test(k) && !(typeof v === "string" && /^https:\/\//i.test(v))))
    .map(([k, v]) => [k, onlySafeLinks(v)]));
}

export async function unseal(data: string, key: Uint8Array<ArrayBuffer>): Promise<SharedReading> {
  let raw: unknown;
  try {
    const b = fromBase64Url(data);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12), additionalData: AAD }, await aes(key, "decrypt"), b.subarray(12)));
    const body = plain.subarray(1);
    raw = JSON.parse(new TextDecoder().decode(plain[0] === 1 ? await through(body, new DecompressionStream("gzip"), MAX_OPEN_BYTES) : body));
  } catch {
    throw new OpenError("unreadable");
  }
  const r = raw as Record<string, unknown> | null;
  if (!r || r.kind !== KIND || r.v !== VERSION || !looksLikeAnalysis(r.analysis)) throw new OpenError("unreadable");
  const n = r.note as SymptomNote | null, day = /^\d{4}-\d{2}-\d{2}$/, at = typeof r.sharedAt === "string" && !Number.isNaN(Date.parse(r.sharedAt)) ? r.sharedAt : new Date().toISOString();
  return {
    analysis: onlySafeLinks(r.analysis) as Analysis,
    recordedAt: typeof r.recordedAt === "string" && day.test(r.recordedAt) ? r.recordedAt : null,
    note: n && Array.isArray(n.tags) ? cleanNote(n.tags, typeof n.text === "string" ? n.text : "", new Date(at)) : null,
    sharedAt: at,
  };
}

export function shareUrl(s: Pick<MyShare, "id" | "key" | "for">, origin = window.location.origin): string {
  return `${origin}/r/${s.id}${s.for === "doctor" ? "?lens=clinician" : "?lens=me"}#${s.key}`;
}

export const sharingStatus = (o?: RequestOptions) => request<{ available: boolean; default_days: number; max_days: number; max_bytes: number }>("/v1/shares/status", {}, o);

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function makeShare(r: Omit<SharedReading, "sharedAt">, opts: { days: number; for: ShareFor; readingId: string | null }, o?: RequestOptions): Promise<MyShare> {
  const key = crypto.getRandomValues(new Uint8Array(32)), token = toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const revoke_hash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  const made = await request<{ id: string; expires_at: string }>("/v1/shares", json({ data: await seal(r, key), revoke_hash, days: opts.days }), { timeoutMs: 60_000, ...o });
  const mine: MyShare = { id: made.id, key: toBase64Url(key), token, expiresAt: made.expires_at, readingId: opts.readingId, for: opts.for };
  if (!remember(mine)) {
    // a link nobody could stop is worse than no link
    await stopShare(mine, o).catch(() => undefined);
    throw new ApiError("server", "This browser would not remember the link, so you could not have stopped it. No link was made. Private windows often do this.");
  }
  return mine;
}

export async function openShare(id: string, key: string, o?: RequestOptions): Promise<SharedReading & { expiresAt: string }> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw new OpenError("incomplete");
  let row: { data: string; expires_at: string };
  try {
    row = await request(`/v1/shares/${id}`, { cache: "no-store" }, { timeoutMs: 60_000, ...o });
  } catch (e) {
    if (e instanceof ApiError && e.status === 410) throw new OpenError("gone");
    throw e;
  }
  return { ...(await unseal(row.data, fromBase64Url(key))), expiresAt: row.expires_at };
}

/** Stops the link for everyone, then forgets it here. */
export async function stopShare(s: MyShare, o?: RequestOptions): Promise<void> {
  await request(`/v1/shares/${s.id}/revoke`, json({ token: s.token }), o);
  save(load().filter((x) => x.id !== s.id));
}

/** Stops every link of one reading (or all of them): deleting a reading must not leave it open to others. Returns how many
 * could not be stopped; those stay on the list, so they can be stopped later. */
export async function stopLinks(readingId?: string, o?: RequestOptions): Promise<number> {
  const done = await Promise.allSettled(myShares(readingId).map((s) => stopShare(s, o)));
  return done.filter((r) => r.status === "rejected").length;
}

// ── the links this browser made ─────────────────────────────────

const STORE = "cs-shares";
const listeners = new Set<() => void>();
export const onSharesChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

function load(): MyShare[] {
  try {
    const x = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(x) ? x.filter((s) => s && typeof s.id === "string" && typeof s.token === "string" && typeof s.key === "string" && !Number.isNaN(Date.parse(s.expiresAt))) : [];
  } catch { return []; }
}
function save(list: MyShare[]): boolean {
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch { return false; }
  listeners.forEach((f) => f());
  return true;
}
const remember = (s: MyShare) => save([s, ...load()]);

/** Links still working, newest first; optionally only one reading's. Expired ones are forgotten. */
export function myShares(readingId?: string, now = Date.now()): MyShare[] {
  const all = load().filter((s) => Date.parse(s.expiresAt) > now);
  return readingId === undefined ? all : all.filter((s) => s.readingId === readingId);
}
