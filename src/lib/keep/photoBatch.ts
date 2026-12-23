/**
 * Many photos of old printouts, read one at a time into My heart. The server reads one picture in a minute or two,
 * so pictures are sent one after another, never together. Each keeps its own state; nothing is saved until the person
 * says which to keep. A refused picture is said plainly with its reason and is never kept.
 */
import { useEffect, useReducer, useRef } from "react";
import { ApiError } from "@/lib/cardiosense/client";
import { isPhotoFile, PHOTO_MAX_BYTES, photoRefusal, printedDate, readPhoto, type PhotoAnalysis, type PhotoRefusal } from "@/lib/cardiosense/photo";

/** At most this many pictures in one go: about an hour of reading at the slow end. */
export const MAX_BATCH = 30;

export type ItemStatus = "waiting" | "reading" | "read" | "refused" | "failed";
export interface Item {
  id: string; file: File; status: ItemStatus;
  analysis?: PhotoAnalysis; refusal?: PhotoRefusal; error?: string;
  /** when reading started (ms) and how long it took (s) */
  started?: number; seconds?: number;
  /** the date it was recorded (YYYY-MM-DD or ""), from the printout when it shows one */
  date: string; dateText?: string;
  /** an ambiguous printed date (05-03-24): its two readings, for the person to choose; date stays "" until they do */
  dateFirst?: string; dateOther?: string | null;
  keep: boolean; savedId?: string;
  /** not before this time (ms): the service asked to slow down */
  notBefore?: number;
}
export interface Skipped { name: string; why: "format" | "too_large" | "many" }
export interface Batch { items: Item[]; skipped: Skipped[]; paused: boolean }

export type Action =
  | { t: "add"; files: File[] }
  | { t: "start"; id: string; at: number }
  | { t: "read"; id: string; analysis: PhotoAnalysis; at: number; today: string }
  | { t: "refused"; id: string; refusal: PhotoRefusal; at: number }
  | { t: "failed"; id: string; error: string; at: number }
  | { t: "later"; id: string; until: number }
  | { t: "retry"; id: string }
  | { t: "pause"; paused: boolean }
  | { t: "set"; id: string; date?: string; keep?: boolean }
  | { t: "saved"; id: string; savedId: string }
  | { t: "remove"; id: string };

let seq = 0;
const nextId = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Which chosen files can go into the batch, and why the rest cannot. */
export function sortFiles(files: File[], room: number): { take: File[]; skipped: Skipped[] } {
  const take: File[] = [], skipped: Skipped[] = [];
  for (const f of files) {
    if (!isPhotoFile(f)) skipped.push({ name: f.name, why: "format" });
    else if (f.size > PHOTO_MAX_BYTES) skipped.push({ name: f.name, why: "too_large" });
    else if (take.length >= room) skipped.push({ name: f.name, why: "many" });
    else take.push(f);
  }
  return { take, skipped };
}

export function reducer(s: Batch, a: Action): Batch {
  const upd = (id: string, f: (x: Item) => Item) => ({ ...s, items: s.items.map((x) => (x.id === id ? f(x) : x)) });
  switch (a.t) {
    case "add": {
      const { take, skipped } = sortFiles(a.files, MAX_BATCH - s.items.length);
      return { ...s, items: [...s.items, ...take.map((file) => ({ id: nextId(), file, status: "waiting" as const, date: "", keep: false }))], skipped: [...s.skipped, ...skipped] };
    }
    case "start": return upd(a.id, (x) => ({ ...x, status: "reading", started: a.at, error: undefined, notBefore: undefined }));
    case "read": return upd(a.id, (x) => {
      const d = printedDate(a.analysis.printout, a.today);
      const readable = a.analysis.diagnosis?.status !== "refused";
      return { ...x, status: "read", analysis: a.analysis, seconds: secs(x, a.at), date: d && !d.other ? d.iso : "", dateText: d?.text, dateOther: d?.other ? d.other : null, ...(d?.other ? { dateFirst: d.iso } : {}), keep: readable };
    });
    case "refused": return upd(a.id, (x) => ({ ...x, status: "refused", refusal: a.refusal, seconds: secs(x, a.at), keep: false }));
    case "failed": return upd(a.id, (x) => ({ ...x, status: "failed", error: a.error, seconds: secs(x, a.at), keep: false }));
    case "later": return upd(a.id, (x) => ({ ...x, status: "waiting", notBefore: a.until }));
    case "retry": return upd(a.id, (x) => ({ ...x, status: "waiting", error: undefined }));
    case "pause": return { ...s, paused: a.paused };
    case "set": return upd(a.id, (x) => ({ ...x, ...(a.date != null ? { date: a.date } : {}), ...(a.keep != null ? { keep: a.keep && x.status === "read" } : {}) }));
    case "saved": return upd(a.id, (x) => ({ ...x, savedId: a.savedId }));
    case "remove": return { ...s, items: s.items.filter((x) => x.id !== a.id || x.status === "reading") };
  }
}
const secs = (x: Item, at: number) => (x.started != null ? Math.round((at - x.started) / 1000) : undefined);

/** The next picture to read: the first waiting one whose wait (if any) is over. */
export function nextUp(s: Batch, now: number): Item | undefined {
  if (s.paused || s.items.some((x) => x.status === "reading")) return undefined;
  return s.items.find((x) => x.status === "waiting" && !x.savedId && (!x.notBefore || x.notBefore <= now));
}

/** Minutes left, from the pictures read so far (null before the first finishes). */
export function minutesLeft(s: Batch): number | null {
  const done = s.items.filter((x) => x.seconds != null && (x.status === "read" || x.status === "refused"));
  if (!done.length) return null;
  const avg = done.reduce((t, x) => t + x.seconds!, 0) / done.length;
  const left = s.items.filter((x) => x.status === "waiting" || x.status === "reading").length;
  return left ? Math.max(1, Math.round((left * avg) / 60)) : 0;
}

export type Reader = (file: File, o: { signal: AbortSignal }) => Promise<PhotoAnalysis>;

/** Runs the queue: one picture at a time, waiting when the service asks to slow down. `read` is injectable for tests. */
export function usePhotoBatch(read: Reader = (f, o) => readPhoto(f, o), today = new Date().toISOString().slice(0, 10)) {
  const [s, dispatch] = useReducer(reducer, { items: [], skipped: [], paused: false });
  const ctrl = useRef<AbortController | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  // a waiting picture held back by the service wakes the queue when its wait is over
  useEffect(() => {
    const held = s.items.filter((x) => x.status === "waiting" && x.notBefore && x.notBefore > Date.now());
    if (!held.length) return;
    const t = setTimeout(tick, Math.max(50, Math.min(...held.map((x) => x.notBefore!)) - Date.now()));
    return () => clearTimeout(t);
  }, [s.items]);
  const up = nextUp(s, Date.now());
  useEffect(() => {
    if (!up) return;
    const c = new AbortController();
    ctrl.current = c;
    dispatch({ t: "start", id: up.id, at: Date.now() });
    read(up.file, { signal: c.signal })
      .then((analysis) => dispatch({ t: "read", id: up.id, analysis, at: Date.now(), today }))
      .catch((e) => {
        if (c.signal.aborted) return dispatch({ t: "failed", id: up.id, error: "Stopped before it finished.", at: Date.now() });
        const r = photoRefusal(e);
        if (r) return dispatch({ t: "refused", id: up.id, refusal: r, at: Date.now() });
        if (e instanceof ApiError && e.kind === "rate_limited") return dispatch({ t: "later", id: up.id, until: Date.now() + 1000 * (e.retryAfterSeconds ?? 30) });
        dispatch({ t: "failed", id: up.id, error: e instanceof ApiError ? e.message : "It could not be read just now.", at: Date.now() });
      });
  }, [up?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => ctrl.current?.abort(), []);
  return { batch: s, dispatch, stopCurrent: () => ctrl.current?.abort() };
}

