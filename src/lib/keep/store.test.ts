import { describe, expect, it } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { memoryBackend, migrate } from "./backend";
import { KeepError, KeepStore, SELF_NAME, cleanNote, formatBytes, needsEmergency, summarize } from "./store";
import { EXPORT_KIND } from "./types";

const A = (x: unknown) => x as Analysis;

function make() {
  let t = Date.parse("2026-12-01T10:00:00Z");
  let n = 0;
  return new KeepStore(memoryBackend(), () => new Date((t += 60_000)), () => `id${++n}`);
}

describe("profiles", () => {
  it("makes 'Me' on first use, once", async () => {
    const s = make();
    const p = await s.profiles();
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ name: SELF_NAME, self: true });
    expect(await s.profiles()).toEqual(p);
  });

  it("adds, renames and refuses empty, long and duplicate names", async () => {
    const s = make();
    const papa = await s.addProfile("  Papa  ");
    expect(papa.name).toBe("Papa");
    await expect(s.addProfile(" ")).rejects.toMatchObject({ code: "nameEmpty" });
    await expect(s.addProfile("x".repeat(41))).rejects.toMatchObject({ code: "nameLong" });
    await expect(s.addProfile("papa")).rejects.toMatchObject({ code: "nameTaken" });
    expect((await s.renameProfile(papa.id, "Papa ji")).name).toBe("Papa ji");
    expect((await s.renameProfile(papa.id, "papa ji")).name).toBe("papa ji"); // its own name, recased
    await expect(s.renameProfile("nope", "X")).rejects.toBeInstanceOf(KeepError);
    expect((await s.profiles()).map((p) => p.name)).toEqual(["Me", "papa ji"]);
  });

  it("deletes a person with all their readings; the last one is replaced by a fresh 'Me'", async () => {
    const s = make();
    const [me] = await s.profiles();
    const papa = await s.addProfile("Papa");
    await s.save({ analysis: A(norm), title: "one", source: { kind: "demo", name: "n" }, profileId: papa.id });
    await s.save({ analysis: A(norm), title: "two", source: { kind: "demo", name: "n" }, profileId: me.id });
    expect(await s.deleteProfile(papa.id)).toEqual({ readings: 1, strips: 0 });
    expect((await s.readings()).map((r) => r.title)).toEqual(["two"]);
    await s.deleteProfile(me.id);
    const left = await s.profiles();
    expect(left).toHaveLength(1);
    expect(left[0].self).toBe(true);
    expect(await s.readings()).toEqual([]);
  });
});

describe("readings", () => {
  it("saves the whole analysis, with a light summary for the timeline", async () => {
    const s = make();
    const [me] = await s.profiles();
    const m = await s.save({ analysis: A(norm), title: "Normal", source: { kind: "demo", name: "ptbxl00057_norm" }, profileId: me.id });
    expect(m.summary.status).toBe("ok");
    expect(m.summary.likely.map((l) => l.code).sort()).toEqual(["NORM", "SR"]);
    expect(Math.round(m.summary.hr!)).toBe(65);
    expect(m.bytes).toBeGreaterThan(1000);
    const back = await s.reading(m.id);
    expect(back?.analysis).toEqual(norm);
    expect(await s.reading("missing")).toBeNull();
    await expect(s.save({ analysis: A(norm), title: "x", source: { kind: "upload", name: "a.csv" }, profileId: "ghost" })).rejects.toMatchObject({ code: "noProfile" });
  });

  it("lists newest first by recorded date where known, else saved date", async () => {
    const s = make();
    const [me] = await s.profiles();
    const old = await s.save({ analysis: A(norm), title: "old", source: { kind: "import" }, profileId: me.id, recordedAt: "2019-03-02" });
    await s.save({ analysis: A(norm), title: "first-saved", source: { kind: "import" }, profileId: me.id });
    await s.save({ analysis: A(norm), title: "last-saved", source: { kind: "import" }, profileId: me.id });
    expect((await s.readings(me.id)).map((r) => r.title)).toEqual(["last-saved", "first-saved", "old"]);
    await s.setRecordedAt(old.id, "2030-01-01");
    expect((await s.readings(me.id))[0].title).toBe("old");
    await expect(s.setRecordedAt(old.id, "2030-13-45")).rejects.toMatchObject({ code: "badDate" });
    await s.setRecordedAt(old.id, null);
  });

  it("summarises a refused reading without findings", () => {
    const sum = summarize(A(refused));
    expect(sum.status).toBe("refused");
    expect(sum.likely).toEqual([]);
    expect(sum.hr).toBeNull();
  });

  it("deletes one reading and can undo it", async () => {
    const s = make();
    const [me] = await s.profiles();
    const m = await s.save({ analysis: A(norm), title: "x", source: { kind: "import" }, profileId: me.id });
    const gone = await s.deleteReading(m.id);
    expect(await s.readings()).toEqual([]);
    await s.restore(gone);
    expect((await s.reading(m.id))?.meta).toEqual(m);
  });
});

describe("symptom notes", () => {
  it("keeps known tags in a fixed order and trims text; an empty note is no note", async () => {
    const s = make();
    const [me] = await s.profiles();
    const m = await s.save({ analysis: A(norm), title: "x", source: { kind: "import" }, profileId: me.id });
    const n = await s.setNote(m.id, ["fainting", "palpitations", "bogus" as never], "  after stairs ");
    expect(n.note).toMatchObject({ tags: ["palpitations", "fainting"], text: "after stairs" });
    expect((await s.setNote(m.id, [], "   ")).note).toBeNull();
    expect(cleanNote([], "x".repeat(2000), new Date())!.text).toHaveLength(1000);
  });

  it("asks for emergency help first for chest pain, fainting or trouble breathing, tapped or typed", () => {
    expect(needsEmergency(["chestPain"])).toBe(true);
    expect(needsEmergency(["fainting", "tiredness"])).toBe(true);
    expect(needsEmergency(["breathlessness"])).toBe(true);
    expect(needsEmergency(["palpitations", "dizziness", "tiredness"])).toBe(false);
    expect(needsEmergency([], "pain in my chest since lunch")).toBe(true);
    expect(needsEmergency(["tiredness"], "tired but no chest pain")).toBe(false);
    expect(needsEmergency(null)).toBe(false);
  });
});

describe("export, import, delete all", () => {
  it("round-trips everything through one file, and re-importing never doubles", async () => {
    const s = make();
    const [me] = await s.profiles();
    const papa = await s.addProfile("Papa");
    const r = await s.save({ analysis: A(norm), title: "Papa 2019", source: { kind: "upload", name: "p.csv" }, profileId: papa.id, recordedAt: "2019-05-06" });
    await s.setNote(r.id, ["chestPain"], "sharp");
    await s.save({ analysis: A(refused), title: "flat", source: { kind: "upload", name: "f.csv" }, profileId: me.id });
    const file = JSON.parse(JSON.stringify(await s.exportAll()));
    expect(file.kind).toBe(EXPORT_KIND);
    expect(file.schema).toBe(3);
    expect(file.readings).toHaveLength(2);

    const t = new KeepStore(memoryBackend());
    expect(await t.importAll(file)).toEqual({ profiles: 2, readings: 2, strips: 0, experiments: 0, skipped: 0 });
    expect(await t.importAll(file)).toEqual({ profiles: 0, readings: 2, strips: 0, experiments: 0, skipped: 0 });
    expect(await t.readings()).toHaveLength(2);
    const back = await t.reading(r.id);
    expect(back?.analysis).toEqual(norm);
    expect(back?.meta.note?.tags).toEqual(["chestPain"]);
    expect(back?.meta.recordedAt).toBe("2019-05-06");
    expect((await t.profiles()).map((p) => p.name).sort()).toEqual(["Me", "Papa"]);
  });

  it("refuses other files and skips broken entries", async () => {
    const s = make();
    await expect(s.importAll({ hello: 1 })).rejects.toMatchObject({ code: "badFile" });
    await expect(s.importAll({ kind: EXPORT_KIND, schema: 99, profiles: [], readings: [] })).rejects.toMatchObject({ code: "newerFile" });
    const res = await s.importAll({
      kind: EXPORT_KIND, schema: 1,
      profiles: [{ id: "p1", name: "Maa" }, { nope: true }],
      readings: [
        { id: "r1", profileId: "p1", title: "ok", analysis: norm, savedAt: "2026-01-01T00:00:00Z" },
        { id: "r2", profileId: "p1", analysis: { not: "an analysis" } },
        { id: "r3", profileId: "nobody", analysis: norm },
      ],
    });
    expect(res).toEqual({ profiles: 1, readings: 1, strips: 0, experiments: 0, skipped: 3 });
  });

  it("deletes everything at once, and reports what is stored", async () => {
    const s = make();
    const [me] = await s.profiles();
    await s.save({ analysis: A(norm), title: "x", source: { kind: "import" }, profileId: me.id });
    const u = await s.usage();
    expect(u.readings).toBe(1);
    expect(u.bytes).toBeGreaterThan(1000);
    await s.deleteAll();
    expect(await s.readings()).toEqual([]);
    expect((await s.usage()).readings).toBe(0);
    expect((await s.profiles())[0].name).toBe("Me");
  });

  it("formats sizes plainly", () => {
    expect(formatBytes(300)).toBe("1 KB");
    expect(formatBytes(340_000)).toBe("340 KB");
    expect(formatBytes(1_230_000)).toBe("1.2 MB");
  });
});

describe("schema", () => {
  const fakeDb = () => {
    const made: Record<string, string[]> = {};
    const db = {
      createObjectStore: (name: string) => {
        if (made[name]) throw new Error(`${name} exists`);
        made[name] = [];
        return { createIndex: (i: string) => made[name].push(i) };
      },
    } as unknown as IDBDatabase;
    return { made, db };
  };
  it("a new database gets every store and the profile indexes", () => {
    const { made, db } = fakeDb();
    migrate(db, 0);
    expect(made).toEqual({ profiles: [], readings: ["profileId"], analyses: [], strips: ["profileId"], stripData: [], experiments: ["profileId"] });
  });
  it("an older database only gains the stores it lacks (its readings are left as they are)", () => {
    const { made, db } = fakeDb();
    migrate(db, 1);
    expect(made).toEqual({ strips: ["profileId"], stripData: [], experiments: ["profileId"] });
    const again = fakeDb();
    migrate(again.db, 2);
    expect(again.made).toEqual({ experiments: ["profileId"] });
    const now = fakeDb();
    migrate(now.db, 3);
    expect(now.made).toEqual({});
  });

  it("a failed write changes nothing", async () => {
    const b = memoryBackend();
    await b.write([{ store: "profiles", put: { id: "a", name: "A" } }]);
    await expect(b.write([{ store: "profiles", clear: true }, { store: "profiles", put: { name: "no id" } }])).rejects.toThrow();
    expect(await b.all("profiles")).toHaveLength(1);
  });
});

describe("first use", () => {
  it("makes one 'Me' even when asked twice at once", async () => {
    const s = new KeepStore(memoryBackend());
    await Promise.all([s.profiles(), s.profiles(), s.addProfile("Papa")]);
    expect((await s.profiles()).filter((p) => p.self)).toHaveLength(1);
  });
});

describe("photo readings", () => {
  const kept = { dataUrl: "data:image/png;base64,AAAA", type: "image/png", name: "ecg.png", bytes: 3 };
  it("keeps the picture only when given, counts its size, and brings it back with the reading", async () => {
    const s = make();
    const [me] = await s.profiles();
    const m = await s.save({ analysis: A(norm), title: "ecg.png", source: { kind: "photo", name: "ecg.png" }, profileId: me.id, recordedAt: "2024-05-03", photo: kept });
    expect(m).toMatchObject({ photoBytes: 3, recordedAt: "2024-05-03", source: { kind: "photo", name: "ecg.png" } });
    expect(m.bytes).toBe(JSON.stringify(norm).length + kept.dataUrl.length);
    expect((await s.reading(m.id))!.photo).toEqual(kept);
    const bare = await s.save({ analysis: A(norm), title: "x", source: { kind: "photo", name: "x.pdf" }, profileId: me.id });
    expect(bare.photoBytes).toBeUndefined();
    expect((await s.reading(bare.id))!.photo).toBeNull();
  });
  it("leaves kept pictures out of the export, and an import keeps the photo source", async () => {
    const s = make();
    const [me] = await s.profiles();
    await s.save({ analysis: A(norm), title: "ecg.png", source: { kind: "photo", name: "ecg.png" }, profileId: me.id, photo: kept });
    const file = await s.exportAll();
    expect(JSON.stringify(file)).not.toContain("base64");
    expect(file.readings[0]).not.toHaveProperty("photoBytes");
    const t = make();
    await t.importAll(JSON.parse(JSON.stringify(file)));
    expect((await t.readings())[0].source).toEqual({ kind: "photo", name: "ecg.png" });
  });
  it("puts kept pictures in the export only when asked, and an import brings them back, but only real pictures", async () => {
    const s = make();
    const [me] = await s.profiles();
    await s.save({ analysis: A(norm), title: "ecg.png", source: { kind: "photo", name: "ecg.png" }, profileId: me.id, photo: kept });
    expect((await s.usage()).photos).toBe(1);
    const file = JSON.parse(JSON.stringify(await s.exportAll({ photos: true })));
    expect(file.readings[0].photo).toEqual(kept);
    const t = make();
    await t.importAll(file);
    const [r] = await t.readings();
    expect(r.photoBytes).toBe(3);
    expect((await t.reading(r.id))!.photo).toEqual(kept);
    // something that is not a picture never comes in as one
    const sneaky = { ...file, readings: [{ ...file.readings[0], id: "x2", photo: { ...kept, dataUrl: "data:text/html;base64,PHNjcmlwdD4=" } }] };
    const u = make();
    await u.importAll(sneaky);
    const [r2] = await u.readings();
    expect(r2.photoBytes).toBeUndefined();
    expect((await u.reading(r2.id))!.photo).toBeNull();
  });
  it("undo after delete brings the picture back; forgetting it keeps the reading", async () => {
    const s = make();
    const [me] = await s.profiles();
    const m = await s.save({ analysis: A(norm), title: "ecg.png", source: { kind: "photo", name: "ecg.png" }, profileId: me.id, photo: kept });
    await s.restore(await s.deleteReading(m.id));
    expect((await s.reading(m.id))!.photo).toEqual(kept);
    const after = await s.forgetPhoto(m.id);
    expect(after.photoBytes).toBeUndefined();
    expect(after.bytes).toBe(JSON.stringify(norm).length);
    expect((await s.reading(m.id))!.photo).toBeNull();
  });
});
