import { afterEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import { ApiError, getWatchModel, postWatchFiles } from "@/lib/cardiosense/client";
import type { Analysis } from "@/lib/cardiosense/types";
import { memoryBackend } from "@/lib/keep/backend";
import { KeepStore } from "@/lib/keep/store";
import { EXPORT_KIND } from "@/lib/keep/types";
import { RUN_MINUTES, calmFor, latestCalm, stripChange } from "./calm";
import { compareWithClinic, leadISeries } from "./clinic";
import card from "./fixtures/watch-model.json";
import response from "./fixtures/watch-response.json";
import { ImportStopped, isWatchInput, looksLikeAppleCsv, planBatches, prepare, sendBatches, watchKind, type SendFile } from "./importer";
import { whyOf } from "./reason";
import { beatTestOf, oneIn, stripDay, stripStatus, summarizeStrip } from "./strip";
import { buildDays, calendar, mixedTimeline } from "./timeline";
import type { StripMeta, WatchModelCard, WatchResponse, WatchStrip } from "./types";
import { makeZip } from "./zip.test";

const R = response as unknown as WatchResponse;
const strips = () => JSON.parse(JSON.stringify(R.strips)) as WatchStrip[];
const CARD = card as unknown as WatchModelCard;
const BT = beatTestOf(CARD);
let n = 0;
const meta = (s: WatchStrip, extra: Partial<StripMeta> = {}): StripMeta =>
  ({ ...summarizeStrip(s, { id: `s${n++}`, profileId: "p", savedAt: "2026-12-17T10:00:00Z", beatTest: BT }), ...extra });

describe("a strip's facts", () => {
  it("summarises the API answer: label, counts, rate, reason and the lead-I rhythm", () => {
    const m = meta(R.strips[1]);
    expect(m).toMatchObject({ kind: "watch", day: "2026-12-05", label: "Inconclusive", labelKind: "inconclusive", early: 5, typed: true });
    expect(m.counts).toEqual({ N: 34, S: 2, V: 3 });
    expect(Math.round(m.rate!.avg)).toBe(79);
    expect(m.reason).toEqual({ applies: true, rule: "extra_beats", strength: "may explain" });
    expect(stripStatus(m)).toBe("reason");
    expect(stripStatus(meta(R.strips[0]))).toBe("classified");
  });

  it("extra beats only ever may explain a label, on a strip saved with the old claim and on a new one", () => {
    const old = R.strips[1], { main } = whyOf(old);
    expect(old.explanation!.rules_fired[0].strength).toBe("explains");   // what was saved
    expect(main).toMatchObject({ id: "extra_beats", strength: "may explain", source: "https://support.apple.com/en-us/120278" });
    expect(main!.finding).toBe("We found 5 early (extra) beats in 30 s: 3 from the lower chambers (PVCs) and 2 from the upper chambers (PACs). Extra beats make the rhythm irregular, and Apple says a recording can be Inconclusive when it shows signs of a rhythm the app is not designed to recognise.");
    const few = whyOf(R.strips[6]);
    expect(few.main).toMatchObject({ id: "noise", strength: "explains" });
    expect(few.rest.map((r) => r.finding)).toEqual(["We found 1 early (extra) beat in 30 s. So few may or may not explain it."]);
    expect(JSON.stringify([main, few])).not.toMatch(/people report|user reports|plans\//);
    const fresh = { ...main!, finding: "The API's own words.", source_kind: "published by Apple" };
    expect(whyOf({ ...old, explanation: { ...old.explanation!, rules_fired: [fresh] } }).main).toEqual(fresh);
  });

  it("a firm reason comes before a possible one, whatever order they arrive in", () => {
    const old = R.strips[1], short = { id: "short", strength: "explains" as const, finding: "The recording is 12 s long.", source: null, source_kind: null };
    const w = whyOf({ ...old, explanation: { ...old.explanation!, rules_fired: [...old.explanation!.rules_fired, short] } });
    expect(w.main).toEqual(short); expect(w.rest.map((r) => r.id)).toEqual(["extra_beats"]);
  });

  it("keeps the day on the watch's own clock, whatever this browser's time zone", () => {
    expect(stripDay("2026-12-05T23:50:00+05:30", "2026-12-17T10:00:00Z")).toBe("2026-12-05");
    expect(stripDay("2026-12-05T00:10:00-08:00", "x")).toBe("2026-12-05");
    expect(stripDay(null, "2026-12-17T10:00:00")).toBe("2026-12-17");
  });

  it("reads the AAMI numbers from the model card: PVC sensitivity 98.9%, PAC only 18.9% (about 1 in 5)", () => {
    expect(BT).toMatchObject({ test: "MIT-BIH DS2", model: "beats-mitbih 1.0.0" });
    expect(BT!.pvcSe).toBeCloseTo(0.989, 3);
    expect(BT!.pacSe).toBeCloseTo(0.189, 3);
    expect(oneIn(BT!.pacSe)).toBe(5);
    expect(beatTestOf(null)).toBeNull();
    expect(beatTestOf({ beats: { name: "x", version: "1", test: {} } } as WatchModelCard)).toBeNull();
  });

  it("every inconclusive strip in the test export gets a reason", () => {
    for (const s of R.strips.filter((x) => x.watch.kind !== "sinus")) expect(s.explanation?.rule, s.file).toBeTruthy();
  });
});

describe("store: watch strips", () => {
  const fresh = () => {
    let i = 0;
    return new KeepStore(memoryBackend(), () => new Date("2026-12-17T10:00:00Z"), () => `id${++i}`);
  };

  it("saves strips for a person, newest first, and never doubles a re-imported export", async () => {
    const s = fresh();
    const papa = await s.addProfile("Papa");
    const first = await s.saveStrips(papa.id, strips(), BT);
    expect(first).toMatchObject({ added: 7, replaced: 0 });
    const list = await s.strips(papa.id);
    expect(list.map((x) => x.day)).toEqual(["2026-12-12", "2026-12-10", "2026-12-10", "2026-12-10", "2026-12-08", "2026-12-05", "2026-12-01"]);
    await s.setStripNote(list[5].id, ["palpitations"], "felt a flutter");
    const again = await s.saveStrips(papa.id, strips(), BT);
    expect(again).toMatchObject({ added: 0, replaced: 7 });
    expect(await s.strips(papa.id)).toHaveLength(7);
    expect((await s.strip(list[5].id))!.meta.note).toMatchObject({ tags: ["palpitations"], text: "felt a flutter" });
    expect(await s.strips((await s.profiles())[0].id)).toHaveLength(0);
  });

  it("deletes with undo, moves between people, and goes with its person", async () => {
    const s = fresh();
    const papa = await s.addProfile("Papa");
    const [me] = await s.profiles();
    await s.saveStrips(papa.id, strips().slice(0, 2), BT);
    const [a, b] = await s.strips(papa.id);
    const gone = await s.deleteStrip(a.id);
    expect(await s.strips(papa.id)).toHaveLength(1);
    await s.restoreStrip(gone);
    expect(await s.strips(papa.id)).toHaveLength(2);
    await s.moveStrip(b.id, me.id);
    expect(await s.strips(me.id)).toHaveLength(1);
    expect(await s.deleteProfile(papa.id)).toEqual({ readings: 0, strips: 1 });
    expect(await s.strips()).toHaveLength(1);
    expect((await s.usage()).strips).toBe(1);
    await s.deleteAll();
    expect(await s.strips()).toHaveLength(0);
  });

  it("exports strips with the file, imports them back, and still reads schema 1 files", async () => {
    const s = fresh();
    const papa = await s.addProfile("Papa");
    await s.saveStrips(papa.id, strips().slice(0, 3), BT);
    const file = JSON.parse(JSON.stringify(await s.exportAll()));
    expect(file.schema).toBe(3);
    expect(file.strips).toHaveLength(3);
    const t = new KeepStore(memoryBackend());
    expect(await t.importAll(file)).toMatchObject({ profiles: 2, strips: 3, skipped: 0 });
    expect((await t.strips(papa.id))[0].beatTest?.pacSe).toBeCloseTo(0.189, 3);
    file.strips[0].strip = { nope: true };
    expect((await new KeepStore(memoryBackend()).importAll(file)).skipped).toBe(1);
    const v1 = { kind: EXPORT_KIND, schema: 1, exportedAt: "x", profiles: [{ id: "a", name: "A", createdAt: "2026-01-01" }], readings: [] };
    expect(await new KeepStore(memoryBackend()).importAll(v1)).toMatchObject({ profiles: 1, strips: 0 });
    await expect(new KeepStore(memoryBackend()).importAll({ ...v1, schema: 4 })).rejects.toMatchObject({ code: "newerFile" });
  });
});

describe("calm rule", () => {
  const at = (iso: string, s: WatchStrip, extra: Partial<StripMeta> = {}) => meta({ ...s, recorded: iso }, extra);
  const inc = R.strips[3];

  it("calls no change for the same label, rate within 10 bpm and early beats within 2·√(a+b)", () => {
    const a = meta(inc), b = meta(R.strips[4]);
    expect(stripChange(a, b)).toMatchObject({ label: "same", rate: "same", early: "same", unchanged: true });
    expect(stripChange(meta(R.strips[0]), meta(R.strips[1])).early).toBe("up"); // 0 → 5: 5 > 2·√5
    expect(stripChange(meta(R.strips[0]), meta(R.strips[2])).rate).toBe("up"); // 70 → 158 bpm
    expect(stripChange(a, { ...b, early: 3 }).early).toBe("same"); // 4 vs 3
  });

  it("second unchanged strip within an hour: record once more, then stop; third: stop", () => {
    const list = [at("2026-12-10T08:00:00+05:30", inc), at("2026-12-10T08:04:00+05:30", R.strips[4]), at("2026-12-10T08:09:00+05:30", R.strips[5])];
    expect(calmFor(list, list[0].id).advice).toBeNull();
    expect(calmFor(list, list[1].id)).toMatchObject({ position: 2, advice: "onceMore", minutes: 4 });
    expect(calmFor(list, list[2].id)).toMatchObject({ position: 3, advice: "stop", minutes: 9 });
    expect(latestCalm(list)?.latest.id).toBe(list[2].id);
  });

  it("no advice when strips are over an hour apart, or when something changed", () => {
    const far = [at("2026-12-10T08:00:00+05:30", inc), at(`2026-12-10T0${8 + Math.ceil((RUN_MINUTES + 1) / 60)}:01:00+05:30`, R.strips[4])];
    expect(calmFor(far, far[1].id).advice).toBeNull();
    const changed = [at("2026-12-10T08:00:00+05:30", R.strips[0]), at("2026-12-10T08:05:00+05:30", R.strips[1])];
    const c = calmFor(changed, changed[1].id);
    expect(c.advice).toBeNull();
    expect(c.change?.unchanged).toBe(false);
    expect(latestCalm(changed)).toBeNull();
  });
});

describe("timeline", () => {
  const all = R.strips.map((s) => meta(s));
  const reading = { id: "r1", profileId: "p", title: "Clinic ECG", source: { kind: "demo", name: "x" }, savedAt: "2026-12-17T09:00:00Z", recordedAt: "2026-12-05", summary: {} as never, note: null, bytes: 1 } as const;

  it("groups strips and clinic readings by day, newest first", () => {
    const days = buildDays(all, [reading as never]);
    expect(days.map((d) => d.day)).toEqual(["2026-12-12", "2026-12-10", "2026-12-08", "2026-12-05", "2026-12-01"]);
    const d5 = days.find((d) => d.day === "2026-12-05")!;
    expect(d5.strips).toHaveLength(1);
    expect(d5.readings.map((r) => r.id)).toEqual(["r1"]);
    expect(days.find((d) => d.day === "2026-12-10")!.strips.map((s) => s.recorded)).toEqual([
      "2026-12-10T08:09:00+05:30", "2026-12-10T08:04:00+05:30", "2026-12-10T08:00:00+05:30",
    ]);
  });

  it("filters strips (only inconclusive, only with symptoms) but always keeps the clinic baseline", () => {
    const noted = all.map((s, i) => (i === 2 ? { ...s, note: { tags: ["dizziness" as const], text: "", updatedAt: "x" } } : s));
    const inc = buildDays(noted, [reading as never], { inconclusive: true, symptoms: false });
    expect(inc.flatMap((d) => d.strips).every((s) => s.labelKind !== "sinus")).toBe(true);
    expect(inc.some((d) => d.day === "2026-12-01")).toBe(false);
    const sym = buildDays(noted, [reading as never], { inconclusive: false, symptoms: true });
    expect(sym.flatMap((d) => d.strips)).toHaveLength(1);
    expect(sym.flatMap((d) => d.readings)).toHaveLength(1);
    expect(buildDays(noted, [], undefined, "2026-12-10")).toHaveLength(1);
  });

  it("builds Monday-first months with counts per day", () => {
    const [dec] = calendar(all, [reading as never]);
    expect(dec).toMatchObject({ month: "2026-12", year: 2026, index: 12 });
    expect(dec.weeks[0][0]).toBeNull(); // 1 Dec 2026 is a Tuesday: one pad
    expect(dec.weeks[0].findIndex((c) => c?.date === 1)).toBe(1);
    const c10 = dec.weeks.flat().find((c) => c?.day === "2026-12-10")!;
    expect(c10).toMatchObject({ strips: 3, inconclusive: 3, readings: 0 });
    expect(dec.weeks.flat().find((c) => c?.day === "2026-12-05")).toMatchObject({ strips: 1, readings: 1 });
    expect(dec.weeks.every((w) => w.length === 7)).toBe(true);
  });

  it("puts a day of strips as one entry among the readings on My heart", () => {
    const e = mixedTimeline([reading as never], all);
    expect(e.map((x) => (x.kind === "reading" ? x.reading.id : x.day))).toEqual(["2026-12-12", "2026-12-10", "2026-12-08", "r1", "2026-12-05", "2026-12-01"]);
  });
});

describe("watch strip vs clinic 12-lead lead I", () => {
  const a = norm as unknown as Analysis;
  it("calls a rate change only at 10 bpm or more, shows early beats side by side, and lists rhythm differences", () => {
    const inc = strips()[1];
    const c = compareWithClinic(inc, a, true);
    expect(c.rate.watch).toBeCloseTo(79.3, 1);
    expect(c.rate.threshold).toBe(10);
    expect(c.early.watch).toMatchObject({ S: 2, V: 3, seconds: 30, typed: true });
    expect(c.leadI).toBe(true);
    const fast = compareWithClinic(strips()[2], a, true);
    expect(fast.rate.verdict).toBe("up");
    expect(fast.nothingChanged).toBe(false);
    const before = compareWithClinic(strips()[2], a, false);
    expect(before.rate.verdict).toBe("down");
  });

  it("calls no rate change within 10 bpm", () => {
    const s = strips()[0];
    const hr = (norm as unknown as Analysis).measurements.heart_rate_bpm!;
    s.rate.average_bpm = hr + 9;
    expect(compareWithClinic(s, a, true).rate.verdict).toBe("same");
    s.rate.average_bpm = hr + 10;
    expect(compareWithClinic(s, a, true).rate.verdict).toBe("up");
  });

  it("takes lead I out of the 12-lead display in mV", () => {
    const l = leadISeries(a.display)!;
    expect(l.fs).toBe(a.display.fs);
    expect(l.values.length).toBe(a.display.signal.length);
    expect(leadISeries({ ...a.display, leads: ["II"] })).toBeNull();
  });
});

// ── import: detection, unpacking, batching, sending ─────────────────

const CSV = "Name,Test Person\nDate of Birth,\"Jan 1, 1980\"\nRecorded Date,2026-12-01 10:00:00 +0530\nClassification,Sinus Rhythm\n\n1\n2\n";
const file = (name: string, body: string | Uint8Array, type = "") => new File([body as BlobPart], name, { type });

describe("import: what is a watch input", () => {
  it("recognises an Apple export, an Apple CSV and PDFs, and leaves 12-lead files to the reader", async () => {
    const exp = makeZip([{ name: "apple_health_export/export.xml", data: "<x/>" }, { name: "apple_health_export/electrocardiograms/a.csv", data: CSV }]).bytes;
    expect(await watchKind(file("export.zip", exp))).toBe("export");
    expect(await watchKind(file("ecg_2026.csv", CSV))).toBe("csv");
    expect(await watchKind(file("kardia.pdf", "%PDF"))).toBe("pdf");
    expect(await watchKind(file("ptbxl.csv", "I,II,III\n0.1,0.2,0.3\n"))).toBeNull();
    expect(await watchKind(file("rec.zip", makeZip([{ name: "rec.hea", data: "x" }, { name: "rec.dat", data: "y" }]).bytes))).toBeNull();
    expect(await watchKind(file("broken.zip", "not a zip"))).toBeNull();
    expect(await isWatchInput([file("a.csv", CSV), file("b.pdf", "%PDF")])).toBe(true);
    expect(await isWatchInput([file("a.csv", CSV), file("rec.hea", "x")])).toBe(false);
    expect(await isWatchInput([])).toBe(false);
    expect(looksLikeAppleCsv("Recorded Date,2026\nClassification,Inconclusive")).toBe(true);
  });
});

describe("import: preparing what is sent", () => {
  it("unpacks only the ECG folder of an export, passes CSVs and PDFs, and refuses the rest", async () => {
    const exp = makeZip([
      { name: "apple_health_export/export.xml", data: "<HealthData/>" },
      { name: "apple_health_export/electrocardiograms/ecg_1.csv", data: CSV },
      { name: "apple_health_export/electrocardiograms/ecg_2.csv", data: CSV },
    ]).bytes;
    const p = await prepare([file("export.zip", exp), file("ecg_1.csv", CSV), file("watch.pdf", "%PDF"), file("photo.jpg", "x")]);
    expect(p.send.map((s) => s.name)).toEqual(["ecg_1.csv", "ecg_2.csv", "ecg_1-2.csv", "watch.pdf"]);
    expect(p.send.map((s) => s.from)).toEqual(["export.zip", "export.zip", "ecg_1.csv", "watch.pdf"]);
    expect(p.send.some((s) => /xml/i.test(s.name))).toBe(false);
    expect(p.zips).toEqual([{ name: "export.zip", ecg: 2, other: 1, apple: true, hasExportXml: true }]);
    expect(p.skipped).toEqual([{ name: "photo.jpg", why: "unsupported" }]);
  });

  it("says when an export has no ECGs or a zip can't be read", async () => {
    const empty = makeZip([{ name: "apple_health_export/export.xml", data: "<x/>" }]).bytes;
    const p = await prepare([file("export.zip", empty), file("bad.zip", "nope")]);
    expect(p.send).toEqual([]);
    expect(p.skipped).toEqual([{ name: "export.zip", why: "noEcg" }, { name: "bad.zip", why: "notZip" }]);
  });

  it("refuses a CSV too large to be a strip", async () => {
    const big = { name: "huge.csv", size: 5 * 1024 * 1024 } as File;
    const p = await prepare([Object.assign(file("huge.csv", "x"), {}), big].slice(1));
    expect(p.skipped).toEqual([{ name: "huge.csv", why: "tooLarge" }]);
  });
});

describe("import: batches", () => {
  it("splits by count and by size, keeping order", () => {
    const items = Array.from({ length: 120 }, (_, i) => ({ size: 150_000, i }));
    expect(planBatches(items).map((b) => b.length)).toEqual([50, 50, 20]);
    expect(planBatches(items).flat().map((x) => x.i)).toEqual(items.map((x) => x.i));
    expect(planBatches([{ size: 15 }, { size: 10 }, { size: 10 }], 200, 25).map((b) => b.length)).toEqual([2, 1]);
    expect(planBatches([{ size: 99 }], 200, 25)).toEqual([[{ size: 99 }]]); // one big file still goes, alone
    expect(planBatches([])).toEqual([]);
  });

  const send = (n: number): SendFile[] => Array.from({ length: n }, (_, i) => ({ name: `f${i}.csv`, size: 1, file: file(`f${i}.csv`, "1"), from: "x" }));

  it("sends batch after batch, saving each; a batch with nothing readable (422) keeps its problems and goes on", async () => {
    const seen: number[] = [];
    const post = vi.fn(async (files: File[]) => {
      if (files[0].name === "f1.csv") throw new ApiError("invalid", "No watch ECG", ["f1.csv: not an ECG"], 422);
      return { ...R, strips: R.strips.slice(0, files.length), errors: [] } as WatchResponse;
    });
    const got: { strips: number; errors: unknown[] }[] = [];
    await sendBatches([send(1), [send(2)[1]], send(1)], post, async (i, r) => { seen.push(i); got.push({ strips: r.strips.length, errors: r.errors }); });
    expect(seen).toEqual([0, 1, 2]);
    expect(got[1]).toEqual({ strips: 0, errors: [{ file: "f1.csv", error: "not an ECG" }] });
  });

  it("stops at 429, 413 or offline and says which batch to resume from", async () => {
    for (const kind of ["rate_limited", "too_large", "offline"] as const) {
      let calls = 0;
      const post = async () => { if (calls++ === 1) throw new ApiError(kind, kind); return R; };
      const done: number[] = [];
      const err = await sendBatches([send(1), send(1), send(1)], post, (i) => { done.push(i); }).catch((e) => e);
      expect(err).toBeInstanceOf(ImportStopped);
      expect(err.next).toBe(1);
      expect((err.cause as ApiError).kind).toBe(kind);
      expect(done).toEqual([0]);
      const resumed: number[] = [];
      await sendBatches([send(1), send(1), send(1)], async () => R, (i) => { resumed.push(i); }, err.next);
      expect(resumed).toEqual([1, 2]);
    }
  });
});

describe("API client: watch endpoints", () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

  it("posts every file as `files` to /v1/ecg/watch", async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => ok(R));
    const res = await postWatchFiles<WatchResponse>([file("a.csv", CSV), file("b.pdf", "%PDF")], { fetchImpl: f as unknown as typeof fetch });
    expect(res.strips).toHaveLength(7);
    const [url, init] = f.mock.calls[0];
    expect(url).toMatch(/\/v1\/ecg\/watch$/);
    expect(init.method).toBe("POST");
    expect((init.body as FormData).getAll("files").map((x) => (x as File).name)).toEqual(["a.csv", "b.pdf"]);
  });

  it("turns 422, 413 and 429 into their kinds, with the problems and the wait", async () => {
    const fail = (status: number, body: unknown, headers: Record<string, string> = {}) =>
      (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;
    await expect(postWatchFiles([file("x.jpg", "x")], { fetchImpl: fail(422, { error: "No watch ECG could be read.", problems: ["x.jpg: not supported"] }) }))
      .rejects.toMatchObject({ kind: "invalid", problems: ["x.jpg: not supported"] });
    await expect(postWatchFiles([file("x.zip", "x")], { fetchImpl: fail(413, { error: "Over 25 MB." }) })).rejects.toMatchObject({ kind: "too_large" });
    await expect(postWatchFiles([file("x.csv", "x")], { fetchImpl: fail(429, { error: "slow down" }, { "retry-after": "30" }) }))
      .rejects.toMatchObject({ kind: "rate_limited", retryAfterSeconds: 30 });
  });

  it("says offline when the device is offline", async () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    const f = (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    await expect(postWatchFiles([file("a.csv", CSV)], { fetchImpl: f })).rejects.toMatchObject({ kind: "offline" });
  });

  it("fetches the model card", async () => {
    const f = vi.fn(async () => ok(card));
    const c = await getWatchModel<WatchModelCard>({ fetchImpl: f as unknown as typeof fetch });
    expect(beatTestOf(c)).toEqual(BT);
  });
});
