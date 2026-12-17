import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  MAX_ECG_ENTRIES,
  ZipError,
  browserInflate,
  bytesSource,
  listEntries,
  pickEcgEntries,
  readEntry,
  unpackEcgs,
  type ByteSource,
} from "./zip";

type In = { name: string; data: string | Uint8Array; store?: boolean; encrypted?: boolean };
const enc = new TextEncoder();

/** A real zip file, built byte by byte (optionally with ZIP64 end records and sizes). */
export function makeZip(entries: In[], opts: { zip64?: boolean; comment?: string } = {}): { bytes: Uint8Array; ranges: Record<string, [number, number]> } {
  const chunks: number[] = [];
  const push = (...b: number[]) => chunks.push(...b);
  const w16 = (v: number) => push(v & 255, (v >> 8) & 255);
  const w32 = (v: number) => push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
  const w64 = (v: number) => { w32(v % 0x100000000); w32(Math.floor(v / 0x100000000)); };
  const central: { name: Uint8Array; method: number; flags: number; csize: number; size: number; off: number }[] = [];
  const ranges: Record<string, [number, number]> = {};
  for (const e of entries) {
    const raw = typeof e.data === "string" ? enc.encode(e.data) : e.data;
    const method = e.store ? 0 : 8;
    const body = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = enc.encode(e.name);
    const flags = (e.encrypted ? 1 : 0) | 0x800;
    const off = chunks.length;
    w32(0x04034b50); w16(20); w16(flags); w16(method); w16(0); w16(0); w32(0); w32(body.length); w32(raw.length);
    w16(name.length); w16(0);
    push(...Array.from(name));
    ranges[e.name] = [chunks.length, chunks.length + body.length];
    for (let i = 0; i < body.length; i++) chunks.push(body[i]);
    central.push({ name, method, flags, csize: body.length, size: raw.length, off });
  }
  const dirAt = chunks.length;
  for (const c of central) {
    const z = !!opts.zip64;
    w32(0x02014b50); w16(45); w16(45); w16(c.flags); w16(c.method); w16(0); w16(0); w32(0);
    w32(z ? 0xffffffff : c.csize); w32(z ? 0xffffffff : c.size);
    w16(c.name.length); w16(z ? 28 : 0); w16(0); w16(0); w16(0); w32(0); w32(z ? 0xffffffff : c.off);
    push(...Array.from(c.name));
    if (z) { w16(1); w16(24); w64(c.size); w64(c.csize); w64(c.off); }
  }
  const dirSize = chunks.length - dirAt;
  if (opts.zip64) {
    const recAt = chunks.length;
    w32(0x06064b50); w64(44); w16(45); w16(45); w32(0); w32(0); w64(central.length); w64(central.length); w64(dirSize); w64(dirAt);
    w32(0x07064b50); w32(0); w64(recAt); w32(1);
  }
  const c = enc.encode(opts.comment ?? "");
  w32(0x06054b50); w16(0); w16(0);
  w16(opts.zip64 ? 0xffff : central.length); w16(opts.zip64 ? 0xffff : central.length);
  w32(opts.zip64 ? 0xffffffff : dirSize); w32(opts.zip64 ? 0xffffffff : dirAt); w16(c.length);
  push(...Array.from(c));
  return { bytes: Uint8Array.from(chunks), ranges };
}

/** Records every byte range read, to prove what was never touched. */
function spy(bytes: Uint8Array): ByteSource & { reads: [number, number][] } {
  const reads: [number, number][] = [];
  return { size: bytes.length, reads, read: async (o, l) => { reads.push([o, o + l]); return bytes.slice(o, o + l); } };
}

const CSV = "Name,Test\nRecorded Date,2026-12-01 10:00:00 +0530\nClassification,Sinus Rhythm\n\n1.0\n2.0\n";
// stored, and larger than the 64 kB tail read: like a real export, its bytes lie well away from the index
const BIG_XML = "<HealthData>" + Array.from({ length: 20000 }, (_, i) => `<R v="${(i * 7919) % 10007}"/>`).join("") + "</HealthData>";
const XML = "<HealthData>" + "<Record/>".repeat(5000) + "</HealthData>";
const apple = (extra: In[] = []) => makeZip([
  { name: "apple_health_export/export.xml", data: BIG_XML, store: true },
  { name: "apple_health_export/export_cda.xml", data: "<cda/>" },
  { name: "apple_health_export/electrocardiograms/ecg_2026-12-01.csv", data: CSV },
  { name: "apple_health_export/electrocardiograms/ecg_2026-12-05_1.csv", data: CSV.replace("Sinus Rhythm", "Inconclusive"), store: true },
  { name: "apple_health_export/workout-routes/route_1.gpx", data: "<gpx/>" },
  { name: "__MACOSX/apple_health_export/electrocardiograms/._ecg_2026-12-01.csv", data: "junk" },
  ...extra,
]);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe("zip reader: the central directory", () => {
  it("lists every entry with its sizes and offsets", async () => {
    const { bytes } = apple();
    const list = await listEntries(bytesSource(bytes));
    expect(list.map((e) => e.name)).toContain("apple_health_export/export.xml");
    expect(list).toHaveLength(6);
    const ecg = list.find((e) => e.name.endsWith("ecg_2026-12-01.csv"))!;
    expect(ecg.method).toBe(8);
    expect(ecg.size).toBe(CSV.length);
  });

  it("reads ZIP64 end records and sizes", async () => {
    const { bytes } = makeZip([{ name: "a/electrocardiograms/x.csv", data: CSV }], { zip64: true });
    const list = await listEntries(bytesSource(bytes));
    expect(list[0]).toMatchObject({ name: "a/electrocardiograms/x.csv", size: CSV.length });
    expect(text(await readEntry(bytesSource(bytes), list[0], browserInflate))).toBe(CSV);
  });

  it("finds the end record behind a zip comment", async () => {
    const { bytes } = makeZip([{ name: "electrocardiograms/x.csv", data: CSV }], { comment: "made by a phone" });
    expect(await listEntries(bytesSource(bytes))).toHaveLength(1);
  });

  it("refuses what is not a zip", async () => {
    await expect(listEntries(bytesSource(enc.encode("not a zip at all, just some text here")))).rejects.toMatchObject({ code: "notZip" });
    await expect(listEntries(bytesSource(new Uint8Array(5)))).rejects.toBeInstanceOf(ZipError);
  });
});

describe("zip reader: only the ECG folder", () => {
  it("picks electrocardiograms/*.csv in an Apple export, and nothing else", async () => {
    const p = pickEcgEntries(await listEntries(bytesSource(apple().bytes)));
    expect(p.apple).toBe(true);
    expect(p.hasExportXml).toBe(true);
    expect(p.ecg.map((e) => e.name)).toEqual([
      "apple_health_export/electrocardiograms/ecg_2026-12-01.csv",
      "apple_health_export/electrocardiograms/ecg_2026-12-05_1.csv",
    ]);
    expect(p.other).toBe(4);
  });

  it("never reads a byte of export.xml (only the index names it)", async () => {
    const { bytes, ranges } = apple();
    const src = spy(bytes);
    const out = await unpackEcgs(src);
    expect(out.files.map((f) => f.name)).toEqual(["ecg_2026-12-01.csv", "ecg_2026-12-05_1.csv"]);
    expect(text(out.files[0].bytes)).toBe(CSV);
    expect(text(out.files[1].bytes)).toContain("Inconclusive");
    const [a, b] = ranges["apple_health_export/export.xml"];
    expect(b - a).toBeGreaterThan(200_000);
    expect(src.reads.filter(([s, e]) => s < b && e > a)).toEqual([]);
    // everything read adds up to the index and the two ECGs: a small part of the file
    expect(src.reads.reduce((n, [s, e]) => n + (e - s), 0)).toBeLessThan(bytes.length / 2);
  });

  it("in a zip that is not an Apple export, takes CSVs and PDFs but never XML", async () => {
    const { bytes } = makeZip([
      { name: "kardia/a.pdf", data: "%PDF-1.4" },
      { name: "b.csv", data: CSV },
      { name: "notes.xml", data: "<x/>" },
      { name: "photo.jpg", data: "jpg" },
    ]);
    const out = await unpackEcgs(bytesSource(bytes));
    expect(out.picked.apple).toBe(false);
    expect(out.files.map((f) => f.name)).toEqual(["a.pdf", "b.csv"]);
  });

  it("an Apple export with no ECGs gives nothing to send", async () => {
    const { bytes } = makeZip([{ name: "apple_health_export/export.xml", data: XML }, { name: "apple_health_export/other.csv", data: CSV }]);
    const out = await unpackEcgs(bytesSource(bytes));
    expect(out.picked.apple).toBe(true);
    expect(out.files).toEqual([]);
  });
});

describe("zip reader: limits", () => {
  it("stops a zip bomb at the size cap", async () => {
    const big = new Uint8Array(3000).fill(65);
    const { bytes } = makeZip([{ name: "electrocardiograms/bomb.csv", data: big }]);
    const [e] = await listEntries(bytesSource(bytes));
    await expect(readEntry(bytesSource(bytes), { ...e, size: 10 }, browserInflate, 1000)).rejects.toMatchObject({ code: "tooBig" });
    await expect(readEntry(bytesSource(bytes), e, browserInflate, 1000)).rejects.toMatchObject({ code: "tooBig" });
  });

  it("skips encrypted entries and reports them, keeping the rest", async () => {
    const { bytes } = makeZip([
      { name: "electrocardiograms/locked.csv", data: CSV, encrypted: true, store: true },
      { name: "electrocardiograms/open.csv", data: CSV },
    ]);
    const out = await unpackEcgs(bytesSource(bytes));
    expect(out.files.map((f) => f.name)).toEqual(["open.csv"]);
    expect(out.failed).toEqual([{ name: "locked.csv", code: "encrypted" }]);
  });

  it("refuses more ECG files than it will send", async () => {
    const many = Array.from({ length: MAX_ECG_ENTRIES + 1 }, (_, i) => ({ name: `electrocardiograms/${i}.csv`, data: "1", store: true }));
    await expect(unpackEcgs(bytesSource(makeZip(many).bytes))).rejects.toMatchObject({ code: "tooMany" });
  });

  it("reports progress per entry", async () => {
    const seen: string[] = [];
    await unpackEcgs(bytesSource(apple().bytes), { onEntry: (d, t) => seen.push(`${d}/${t}`) });
    expect(seen).toEqual(["1/2", "2/2"]);
  });
});
