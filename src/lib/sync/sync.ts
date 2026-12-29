/**
 * Keeping My heart the same on several devices, through /v1/readings (backend api/readings.py): the server holds only
 * ciphertext, at most 50 items per account, ~2.8 MB each. Every reading, watch strip and experiment travels as its own sealed
 * one-item export file, opened on the other side by the ordinary import, so a synced copy is exactly what an export and
 * import would have made.
 *
 * One sync = pull, then push:
 *   - on the server, not here, never sent from here      → bring it here (added)
 *   - on the server, not here, but sent from here before  → it was removed here: remove it there too (removed)
 *   - here and there, changed there, unchanged here       → take theirs (updated; a kept picture here stays)
 *   - here and there, changed on both                     → keep this device's (kept), and send it
 *   - here, changed since it was last sent                → send it (sent)
 *   - here, gone from the server after being sent         → removed on another device: never sent again on its own;
 *                                                           the page asks whether to remove it here too (elsewhere)
 * A sync never removes anything from this device by itself. Pictures stay out (they would not fit beside a signal).
 */
import { API_URL } from "@/lib/cardiosense/client";
import type { KeepStore } from "@/lib/keep/store";
import { EXPORT_KIND, type ExportFile } from "@/lib/keep/types";
import { MAX_SEALED, openFile, sealFile } from "./crypto";

export type SyncProblem =
  | { k: "off"; said: string }            // 503: not set up here, or the store is not answering
  | { k: "full"; max: number }            // 409: the account holds its limit
  | { k: "signedOut" }                    // 401: the sign-in ran out
  | { k: "gone"; said: string }           // the account no longer exists (a 401 with its own words)
  | { k: "net" };                         // the API could not be reached
export class SyncError extends Error { constructor(public problem: SyncProblem) { super(problem.k); } }

export interface Remote { id: string; bytes: number; created_at: string; updated_at: string }
export interface Item { id: string; kind: "reading" | "strip" | "experiment"; localId: string; title: string }
export interface SyncResult {
  added: number; updated: number; sent: number; removed: number; kept: number;
  notSent: number; tooLarge: string[]; unreadable: number;
  /** Items here that another device removed from sync; never re-sent unless asked. */
  elsewhere: Item[];
  onServer: number; max: number;
}

/** The server-side name of the item that proves a recovery key: an empty sealed export file. */
export const KEY_CHECK = "cs-key-check";

// ── what this device remembers about each synced item, per account ────────────────────────────────────────────────
interface Seen { fp: string; at: string }
interface State { seen: Record<string, Seen>; elsewhere: string[] }
const stateKey = (account: string) => `cs-sync-state:${account}`;
export function loadState(account: string): State {
  try {
    const s = JSON.parse(localStorage.getItem(stateKey(account)) ?? "null") as State | null;
    if (s && typeof s.seen === "object" && s.seen && Array.isArray(s.elsewhere)) return s;
  } catch { /* fall through */ }
  return { seen: {}, elsewhere: [] };
}
const saveState = (account: string, s: State) => { try { localStorage.setItem(stateKey(account), JSON.stringify(s)); } catch { /* private mode */ } };
export const forgetState = (account: string) => { try { localStorage.removeItem(stateKey(account)); } catch { /* nothing */ } };

/** The id an item has on the server (^[A-Za-z0-9_-]{8,64}$); the three kinds can never collide. */
export const syncId = (kind: Item["kind"], localId: string) =>
  `${{ reading: "r", strip: "s", experiment: "e" }[kind]}-${localId.replace(/[^A-Za-z0-9_-]/g, "_")}`.slice(0, 64).padEnd(8, "_");

// ── the API ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function call(path: string, token: string, init: RequestInit = {}) {
  let r: Response;
  try {
    r = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, ...(init.body ? { "content-type": "application/json" } : {}) },
    });
  } catch { throw new SyncError({ k: "net" }); }
  if (r.ok) return r;
  const body = await r.json().catch(() => ({})) as { error?: unknown; max_readings?: number };
  const said = typeof body.error === "string" ? body.error : "";
  if (/account no longer exists/i.test(said)) throw new SyncError({ k: "gone", said });
  if (r.status === 401) throw new SyncError({ k: "signedOut" });
  if (r.status === 409) throw new SyncError({ k: "full", max: body.max_readings ?? 50 });
  if (r.status === 503) throw new SyncError({ k: "off", said });
  throw new SyncError({ k: "net" });
}

export async function remoteList(token: string): Promise<{ items: Remote[]; max: number; kept: number }> {
  const d = await (await call("/v1/readings", token)).json() as { readings?: Remote[]; max_readings?: number; kept?: number };
  const items = d.readings ?? [];
  // `kept` is the server's own count (the key's proof is not in it); older servers do not send it
  return { items, max: d.max_readings ?? 50, kept: typeof d.kept === "number" ? d.kept : items.filter((r) => r.id !== KEY_CHECK).length };
}
const path = (id: string) => `/v1/readings/${encodeURIComponent(id)}`;
const getSealed = async (id: string, token: string) => ((await (await call(path(id), token)).json()) as { data: string }).data;
const putSealed = (id: string, data: string, token: string) => call(path(id), token, { method: "PUT", body: JSON.stringify({ data }) });
const remove = (id: string, token: string) => call(path(id), token, { method: "DELETE" });

// ── the recovery key's proof ────────────────────────────────────────────────────────────────────────────────────────
const emptyFile = (): ExportFile => ({ kind: EXPORT_KIND, schema: 2, exportedAt: new Date(0).toISOString(), profiles: [], readings: [], strips: [] });
/** Whether this account already has a key: its proof is on the server. */
export const hasKeyCheck = async (token: string) => (await remoteList(token)).items.some((r) => r.id === KEY_CHECK);
/** Throws WrongKey when `key` is not the one the account was set up with. */
export async function checkKey(key: CryptoKey, token: string): Promise<void> { await openFile(await getSealed(KEY_CHECK, token), key); }
export async function writeKeyCheck(key: CryptoKey, token: string): Promise<void> { await putSealed(KEY_CHECK, await sealFile(emptyFile(), key), token); }

// ── items on this device ────────────────────────────────────────────────────────────────────────────────────────────
export async function localItems(store: KeepStore): Promise<Item[]> {
  const [readings, strips, experiments] = await Promise.all([store.readings(), store.strips(), store.experiments()]);
  return [
    ...readings.map((m): Item => ({ id: syncId("reading", m.id), kind: "reading", localId: m.id, title: m.title })),
    ...strips.map((s): Item => ({ id: syncId("strip", s.id), kind: "strip", localId: s.id, title: s.file })),
    ...experiments.map((e): Item => ({ id: syncId("experiment", e.id), kind: "experiment", localId: e.id, title: `${e.sides[0]} or ${e.sides[1]}` })),
  ];
}

/** A one-item export file: the item and its person, no picture; the same bytes every time for the same content. */
async function oneFile(store: KeepStore, item: Item): Promise<ExportFile | null> {
  const people = await store.profiles();
  if (item.kind === "reading") {
    const r = await store.reading(item.localId);
    const person = r && people.find((p) => p.id === r.meta.profileId);
    if (!r || !person) return null;
    const { photoBytes: _p, bytes: _b, ...meta } = r.meta;     // sizes are worked out again on import
    void _p; void _b;
    return { ...emptyFile(), profiles: [person], readings: [{ ...meta, bytes: 0, analysis: r.analysis }] };
  }
  if (item.kind === "experiment") {
    const e = (await store.experiments()).find((x) => x.id === item.localId), who = e && people.find((p) => p.id === e.profileId);
    return e && who ? { ...emptyFile(), schema: 3, profiles: [who], experiments: [e] } : null;
  }
  const s = await store.strip(item.localId);
  const person = s && people.find((p) => p.id === s.meta.profileId);
  if (!s || !person) return null;
  return { ...emptyFile(), profiles: [person], strips: [{ ...s.meta, strip: s.strip }] };
}
async function fingerprint(f: ExportFile): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(f))));
  let s = "";
  for (let i = 0; i < h.length; i++) s += h[i].toString(16).padStart(2, "0");
  return s;
}
const fpOf = async (store: KeepStore, item: Item) => { const f = await oneFile(store, item); return f ? fingerprint(f) : null; };

/** Takes the other device's copy of a reading or strip that is here already, keeping this device's picture. */
async function takeTheirs(store: KeepStore, item: Item, file: unknown) {
  const before = item.kind === "reading" ? await store.reading(item.localId) : null;
  await store.importAll(file);
  if (before?.photo) {
    const now = await store.reading(item.localId);
    if (now) await store.restore({ ...now, meta: { ...now.meta, bytes: now.meta.bytes + before.photo.dataUrl.length, photoBytes: before.photo.bytes }, photo: before.photo });
  }
}

// ── one sync ────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function syncNow(store: KeepStore, key: CryptoKey, token: string, account: string, onStep?: (done: number, of: number) => void): Promise<SyncResult> {
  const state = loadState(account);
  const res: SyncResult = { added: 0, updated: 0, sent: 0, removed: 0, kept: 0, notSent: 0, tooLarge: [], unreadable: 0, elsewhere: [], onServer: 0, max: 50 };
  const save = () => saveState(account, state);
  try {
    const { items: there, max } = await remoteList(token);
    res.max = max;
    const remote = new Map(there.filter((r) => r.id !== KEY_CHECK).map((r) => [r.id, r]));
    let here = new Map((await localItems(store)).map((i) => [i.id, i]));
    const total = remote.size + here.size;
    let step = 0;
    const tick = () => onStep?.(++step, total);

    // pull
    for (const r of Array.from(remote.values())) {
      tick();
      const mine = here.get(r.id), seen = state.seen[r.id];
      if (!mine) {
        if (seen) { await remove(r.id, token); delete state.seen[r.id]; remote.delete(r.id); res.removed++; continue; }
        const file = await openFile(await getSealed(r.id, token), key);           // a WrongKey stops the sync: said plainly
        try {
          const got = await store.importAll(file);
          if (got.readings + got.strips + got.experiments === 0) { res.unreadable++; continue; }
        } catch { res.unreadable++; continue; }
        here = new Map((await localItems(store)).map((i) => [i.id, i]));
        const now = here.get(r.id), fp = now && await fpOf(store, now);
        if (fp) state.seen[r.id] = { fp, at: r.updated_at };
        res.added++;
        continue;
      }
      if (!seen || seen.at === r.updated_at) continue;                            // nothing new there
      if ((await fpOf(store, mine)) !== seen.fp) { res.kept++; continue; }        // changed on both: this device's wins
      const file = await openFile(await getSealed(r.id, token), key);
      try { await takeTheirs(store, mine, file); } catch { res.unreadable++; continue; }
      const fp = await fpOf(store, mine);
      if (fp) state.seen[r.id] = { fp, at: r.updated_at };
      res.updated++;
    }
    save();

    // push
    let room = max - remote.size;                                                 // the key's proof is not counted (backend)
    const elsewhere = new Set(state.elsewhere), pushed: string[] = [];
    for (const item of Array.from(here.values())) {
      tick();
      const r = remote.get(item.id), seen = state.seen[item.id];
      if (!r && (seen || elsewhere.has(item.id))) {                                // removed from sync on another device
        delete state.seen[item.id]; elsewhere.add(item.id); res.elsewhere.push(item); continue;
      }
      const file = await oneFile(store, item);
      if (!file) continue;
      const fp = await fingerprint(file);
      if (r && seen?.fp === fp) continue;
      if (!r && room <= 0) { res.notSent++; continue; }
      const data = await sealFile(file, key);
      if (data.length > MAX_SEALED) { res.tooLarge.push(item.title); continue; }
      try { await putSealed(item.id, data, token); }
      catch (e) { if (e instanceof SyncError && e.problem.k === "full") { res.notSent++; room = 0; continue; } throw e; }
      if (!r) room--;
      state.seen[item.id] = { fp, at: "" };
      pushed.push(item.id);
      res.sent++;
    }
    state.elsewhere = Array.from(elsewhere).filter((id) => here.has(id));
    save();

    // what the server now says, so the next sync knows these were ours
    const after = await remoteList(token);
    for (const r of after.items) if (pushed.includes(r.id) && state.seen[r.id]) state.seen[r.id].at = r.updated_at;
    res.onServer = after.kept;
    return res;
  } finally {
    save();
  }
}

/** Items another device removed from sync: send them again at the next sync, like any other. */
export function sendAgain(account: string, ids: string[]) {
  const s = loadState(account);
  s.elsewhere = s.elsewhere.filter((id) => !ids.includes(id));
  saveState(account, s);
}
/** …or remove them here too. */
export async function removeHere(store: KeepStore, account: string, items: Item[]) {
  for (const i of items) await (i.kind === "reading" ? store.deleteReading(i.localId) : i.kind === "strip" ? store.deleteStrip(i.localId) : store.deleteExperiment(i.localId));
  sendAgain(account, items.map((i) => i.id));
}

/** Every synced copy and the key's proof, gone from the server; each device keeps its own readings. */
export async function removeAll(token: string, account: string): Promise<number> {
  const { items } = await remoteList(token);
  for (const r of items) await remove(r.id, token);
  forgetState(account);
  return items.filter((r) => r.id !== KEY_CHECK).length;
}
