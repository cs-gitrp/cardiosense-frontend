/**
 * From what the person picked to what is sent: Apple exports are unpacked here (only the ECG folder), loose CSVs
 * and watch PDFs go as they are, and everything is split into batches the API takes (at most 200 files and 25 MB a
 * request; we stay well under both so each batch answers in seconds and shows progress).
 */
import { stripToday } from "../cardiosense/safety";
import { ApiError } from "../cardiosense/client";
import type { WatchResponse } from "./types";
import { MAX_ENTRY_BYTES, ZipError, blobSource, listEntries, pickEcgEntries, unpackEcgs, type Inflate, type ZipErrorCode } from "./zip";

export const BATCH_FILES = 50;
export const BATCH_BYTES = 20 * 1024 * 1024;
/** A loose file larger than this can't be a watch strip (an Apple CSV is about 150 kB, a watch PDF under 1 MB). */
export const MAX_LOOSE_BYTES = 20 * 1024 * 1024;

const ext = (n: string) => (n.lastIndexOf(".") < 0 ? "" : n.slice(n.lastIndexOf(".")).toLowerCase());

export type WatchKind = "export" | "zip" | "csv" | "pdf";

/** First bytes of an Apple Health ECG CSV: its header names the recording and the watch's label. */
export function looksLikeAppleCsv(head: string): boolean {
  return /^(Name|Date of Birth|Recorded Date),/m.test(head) && /^(Classification|Recorded Date),/m.test(head);
}

async function headText(f: Blob, n = 2048): Promise<string> {
  const b = await blobSource(f).read(0, Math.min(n, f.size));
  return new TextDecoder().decode(b);
}

/** What kind of watch input a file is, or null when it is not one (a 12-lead file, a photo...). */
export async function watchKind(f: File): Promise<WatchKind | null> {
  const e = ext(f.name);
  try {
    if (e === ".pdf") return "pdf";
    if (e === ".csv") return looksLikeAppleCsv(await headText(f)) ? "csv" : null;
    if (e === ".zip") {
      const p = pickEcgEntries(await listEntries(blobSource(f)));
      if (p.apple) return "export";
      return p.ecg.length && p.ecg.every((x) => /\.pdf$/i.test(x.name)) ? "zip" : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** True when every chosen file is a watch ECG input: then /read sends them to the watch diary, not the 12-lead reader. */
export async function isWatchInput(files: File[]): Promise<boolean> {
  if (!files.length) return false;
  const kinds = await Promise.all(files.map(watchKind));
  return kinds.every((k) => k !== null);
}

export interface SendFile { name: string; size: number; file: File; from: string }
export interface Skipped { name: string; why: "unsupported" | "tooLarge" | "notZip" | "noEcg" | ZipErrorCode }
export interface ZipNote { name: string; ecg: number; other: number; apple: boolean; hasExportXml: boolean }

export interface Prepared {
  send: SendFile[];
  skipped: Skipped[];
  zips: ZipNote[];
}

/** Unpacks zips (ECG folder only) and checks the rest. Names are made unique, as the API reports errors by name. */
export async function prepare(files: File[], opts: { inflate?: Inflate; onZip?: (name: string, done: number, total: number) => void } = {}): Promise<Prepared> {
  const send: SendFile[] = [];
  const skipped: Skipped[] = [];
  const zips: ZipNote[] = [];
  const taken = new Set<string>();
  const unique = (n: string) => {
    let name = n, i = 2;
    const dot = n.lastIndexOf(".");
    while (taken.has(name.toLowerCase())) name = dot > 0 ? `${n.slice(0, dot)}-${i++}${n.slice(dot)}` : `${n}-${i++}`;
    taken.add(name.toLowerCase());
    return name;
  };
  for (const f of files) {
    const e = ext(f.name);
    if (e === ".zip") {
      try {
        const out = await unpackEcgs(blobSource(f), { inflate: opts.inflate, onEntry: (d, t) => opts.onZip?.(f.name, d, t) });
        zips.push({ name: f.name, ecg: out.files.length, other: out.picked.other, apple: out.picked.apple, hasExportXml: out.picked.hasExportXml });
        for (const x of out.failed) skipped.push({ name: `${f.name}/${x.name}`, why: x.code });
        if (!out.picked.ecg.length) skipped.push({ name: f.name, why: "noEcg" });
        for (const x of out.files) {
          const name = unique(x.name);
          const type = /\.pdf$/i.test(name) ? "application/pdf" : "text/csv";
          const file = new File([x.bytes as BlobPart], name, { type });
          send.push({ name, size: file.size, file, from: f.name });
        }
      } catch (x) {
        skipped.push({ name: f.name, why: x instanceof ZipError ? (x.code === "notZip" ? "notZip" : x.code) : "notZip" });
      }
    } else if (e === ".csv" || e === ".pdf") {
      if (f.size > (e === ".csv" ? MAX_ENTRY_BYTES : MAX_LOOSE_BYTES)) { skipped.push({ name: f.name, why: "tooLarge" }); continue; }
      const name = unique(f.name);
      send.push({ name, size: f.size, file: name === f.name ? f : new File([f], name, { type: f.type }), from: f.name });
    } else {
      skipped.push({ name: f.name, why: "unsupported" });
    }
  }
  return { send, skipped, zips };
}

/** Order kept; a new batch starts when the next file would pass either limit. */
export function planBatches<T extends { size: number }>(items: T[], maxFiles = BATCH_FILES, maxBytes = BATCH_BYTES): T[][] {
  const out: T[][] = [];
  let cur: T[] = [];
  let bytes = 0;
  for (const it of items) {
    if (cur.length && (cur.length >= maxFiles || bytes + it.size > maxBytes)) { out.push(cur); cur = []; bytes = 0; }
    cur.push(it);
    bytes += it.size;
  }
  if (cur.length) out.push(cur);
  return out;
}

export interface BatchResult { strips: WatchResponse["strips"]; errors: { file: string; error: string }[] }

/**
 * Sends the batches from `from` on, one at a time, handing each answer to `onBatch` (which saves it) before the
 * next. A batch with nothing readable (422) is not a failure of the import: its files' problems are kept and the
 * next batch goes. Any other error stops here and is thrown with `next`, the batch to resume from.
 */
export async function sendBatches(
  batches: SendFile[][],
  post: (files: File[]) => Promise<WatchResponse>,
  onBatch: (i: number, r: BatchResult) => Promise<void> | void,
  from = 0,
): Promise<void> {
  for (let i = from; i < batches.length; i++) {
    let r: BatchResult;
    try {
      const res = await post(batches[i].map((b) => b.file));
      r = { strips: (res.strips ?? []).map((s, k) => { const today = stripToday(res.safety, k); return today.length ? { ...s, today } : s; }), errors: res.errors ?? [] };
    } catch (e) {
      if (e instanceof ApiError && e.kind === "invalid") {
        const errors = e.problems.length
          ? e.problems.map((p) => { const k = p.indexOf(": "); return k > 0 ? { file: p.slice(0, k), error: p.slice(k + 2) } : { file: "", error: p }; })
          : batches[i].map((b) => ({ file: b.name, error: e.message }));
        r = { strips: [], errors };
      } else {
        throw new ImportStopped(e, i);
      }
    }
    await onBatch(i, r);
  }
}

export class ImportStopped extends Error {
  constructor(public cause: unknown, public next: number) {
    super("import stopped");
    this.name = "ImportStopped";
  }
}
