/**
 * A small zip reader for Apple Health exports, run in the browser so only the ECG files leave the device.
 *
 * A full `export.zip` is often hundreds of megabytes, almost all of it `export.xml` (every other health record).
 * This reads the zip's central directory (the index at its end), picks only the entries under an
 * `electrocardiograms/` folder, and inflates just those, one at a time, from slices of the file. No other entry's
 * data is ever read: `export.xml` is seen in the index by name only.
 *
 * Handles stored and deflated entries, ZIP64 sizes and offsets, and UTF-8 names. Refuses encrypted entries,
 * entries over MAX_ENTRY_BYTES once inflated (a zip bomb stops at the cap), and more than MAX_ECG_ENTRIES.
 */

export const MAX_ENTRY_BYTES = 4 * 1024 * 1024;      // a 30 s strip at 512 Hz is about 150 kB
export const MAX_ECG_ENTRIES = 2000;
export const MAX_DIRECTORY_BYTES = 64 * 1024 * 1024;

/** Reads byte ranges of a file without loading all of it. */
export interface ByteSource {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export function blobSource(blob: Blob): ByteSource {
  return {
    size: blob.size,
    async read(offset, length) {
      const part = blob.slice(offset, offset + length);
      if (typeof part.arrayBuffer === "function") return new Uint8Array(await part.arrayBuffer());
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
        r.onerror = () => reject(r.error);
        r.readAsArrayBuffer(part);
      });
    },
  };
}

export function bytesSource(bytes: Uint8Array): ByteSource {
  return { size: bytes.length, read: async (o, l) => bytes.slice(o, o + l) };
}

export type ZipErrorCode = "notZip" | "encrypted" | "tooBig" | "tooMany" | "badEntry" | "method" | "noInflate";
export class ZipError extends Error {
  constructor(public code: ZipErrorCode, message: string = code) {
    super(message);
    this.name = "ZipError";
  }
}

export interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000;
const u64 = (b: Uint8Array, o: number) => u32(b, o) + u32(b, o + 4) * 0x100000000;

const EOCD = 0x06054b50, EOCD64 = 0x06064b50, LOC64 = 0x07064b50, CEN = 0x02014b50, LOC = 0x04034b50;
const utf8 = new TextDecoder("utf-8");

/** Every entry the zip's index lists. Reads only the end of the file and the index itself. */
export async function listEntries(src: ByteSource): Promise<ZipEntry[]> {
  if (src.size < 22) throw new ZipError("notZip");
  // the end record is the last 22 bytes when the zip has no comment (Apple's exports have none): read just those
  // (and the 20 before, for ZIP64); only a zip with a comment needs the longer search
  let tail = await src.read(Math.max(0, src.size - 42), Math.min(src.size, 42));
  let e = u32(tail, tail.length - 22) === EOCD ? tail.length - 22 : -1;
  if (e < 0) {
    const tailLen = Math.min(src.size, 22 + 0xffff + 20);
    tail = await src.read(src.size - tailLen, tailLen);
    for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === EOCD) { e = i; break; }
  }
  if (e < 0) throw new ZipError("notZip");
  let count = u16(tail, e + 10);
  let dirSize = u32(tail, e + 12);
  let dirOffset = u32(tail, e + 16);
  if (count === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) {
    const l = e - 20;
    if (l < 0 || u32(tail, l) !== LOC64) throw new ZipError("notZip");
    const recAt = u64(tail, l + 8);
    const rec = await src.read(recAt, 56);
    if (u32(rec, 0) !== EOCD64) throw new ZipError("notZip");
    count = u64(rec, 32);
    dirSize = u64(rec, 40);
    dirOffset = u64(rec, 48);
  }
  if (dirSize > MAX_DIRECTORY_BYTES || dirOffset + dirSize > src.size) throw new ZipError("notZip");
  const dir = await src.read(dirOffset, dirSize);
  const out: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > dir.length || u32(dir, p) !== CEN) throw new ZipError("notZip");
    const flags = u16(dir, p + 8);
    const method = u16(dir, p + 10);
    let compressedSize = u32(dir, p + 20);
    let size = u32(dir, p + 24);
    const nameLen = u16(dir, p + 28), extraLen = u16(dir, p + 30), commentLen = u16(dir, p + 32);
    let localOffset = u32(dir, p + 42);
    const name = utf8.decode(dir.subarray(p + 46, p + 46 + nameLen));
    // ZIP64: the real values follow in the 0x0001 extra field, in this order, only for the fields set to all ones
    let x = p + 46 + nameLen;
    const xEnd = x + extraLen;
    while (x + 4 <= xEnd) {
      const id = u16(dir, x), len = u16(dir, x + 2);
      if (id === 0x0001) {
        let q = x + 4;
        if (size === 0xffffffff) { size = u64(dir, q); q += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = u64(dir, q); q += 8; }
        if (localOffset === 0xffffffff) { localOffset = u64(dir, q); q += 8; }
      }
      x += 4 + len;
    }
    out.push({ name, method, flags, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const clean = (name: string) => name.replace(/\\/g, "/");
const base = (name: string) => clean(name).split("/").pop() ?? name;
const junk = (name: string) => /(^|\/)__MACOSX\//.test(clean(name)) || base(name).startsWith(".") || clean(name).endsWith("/");

/** An Apple Health ECG file: a CSV directly inside an `electrocardiograms` folder. */
export const isAppleEcgEntry = (name: string) => !junk(name) && /(^|\/)electrocardiograms\/[^/]+\.csv$/i.test(clean(name));
/** In a zip that is not an Apple export: watch PDFs and ECG CSVs sent as a bundle. Never XML. */
export const isLooseWatchEntry = (name: string) => !junk(name) && /\.(csv|pdf)$/i.test(clean(name));
export const isExportXml = (name: string) => /(^|\/)export(_cda)?\.xml$/i.test(clean(name));

export interface Picked {
  /** The entries to unpack, in index order. */
  ecg: ZipEntry[];
  /** True when the zip is an Apple Health export (it has an electrocardiograms folder or export.xml). */
  apple: boolean;
  /** Entries left untouched (export.xml, workout routes, everything else). */
  other: number;
  hasExportXml: boolean;
}

/** Which entries to unpack. Apple exports: only `electrocardiograms/*.csv`. Other zips: CSVs and PDFs. */
export function pickEcgEntries(entries: ZipEntry[]): Picked {
  const hasExportXml = entries.some((e) => isExportXml(e.name));
  const apple = entries.filter((e) => isAppleEcgEntry(e.name));
  const isApple = apple.length > 0 || hasExportXml;
  const ecg = isApple ? apple : entries.filter((e) => isLooseWatchEntry(e.name));
  return { ecg, apple: isApple, other: entries.length - ecg.length, hasExportXml };
}

export type Inflate = (data: Uint8Array, limit: number) => Promise<Uint8Array>;

/** Raw deflate with the browser's own DecompressionStream, stopping once `limit` bytes come out. */
export const browserInflate: Inflate = async (data, limit) => {
  if (typeof DecompressionStream === "undefined") throw new ZipError("noInflate");
  const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data); c.close(); } })
    .pipeThrough(new DecompressionStream("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw new ZipError("tooBig");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

/** The bytes of one entry: reads its local header and its data, nothing else. */
export async function readEntry(src: ByteSource, e: ZipEntry, inflate: Inflate = browserInflate, limit = MAX_ENTRY_BYTES): Promise<Uint8Array> {
  if (e.flags & 1) throw new ZipError("encrypted");
  if (e.size > limit) throw new ZipError("tooBig");
  const head = await src.read(e.localOffset, 30);
  if (head.length < 30 || u32(head, 0) !== LOC) throw new ZipError("badEntry");
  const start = e.localOffset + 30 + u16(head, 26) + u16(head, 28);
  if (start + e.compressedSize > src.size) throw new ZipError("badEntry");
  const data = await src.read(start, e.compressedSize);
  if (e.method === 0) return data;
  if (e.method !== 8) throw new ZipError("method");
  return inflate(data, Math.min(limit, Math.max(e.size, 1)));
}

export interface Unpacked {
  files: { name: string; bytes: Uint8Array }[];
  /** Entries that could not be unpacked, with why. */
  failed: { name: string; code: ZipErrorCode }[];
  picked: Picked;
}

/** The ECG files inside a zip, ready to send. `onEntry` reports progress (done, total). */
export async function unpackEcgs(src: ByteSource, opts: { inflate?: Inflate; onEntry?: (done: number, total: number) => void } = {}): Promise<Unpacked> {
  const picked = pickEcgEntries(await listEntries(src));
  if (picked.ecg.length > MAX_ECG_ENTRIES) throw new ZipError("tooMany");
  const files: Unpacked["files"] = [];
  const failed: Unpacked["failed"] = [];
  let i = 0;
  for (const e of picked.ecg) {
    try {
      files.push({ name: base(e.name), bytes: await readEntry(src, e, opts.inflate) });
    } catch (x) {
      failed.push({ name: base(e.name), code: x instanceof ZipError ? x.code : "badEntry" });
    }
    opts.onEntry?.(++i, picked.ecg.length);
  }
  return { files, failed, picked };
}
