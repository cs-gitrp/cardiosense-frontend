import { describe, expect, it } from "vitest";
import type { Statement } from "@/lib/cardiosense/types";
import normal from "../../../public/examples/ptbxl00057_norm.json";
import { askInOrder, lostQuestion } from "../guide/questions";
import h1222 from "../../../public/examples/block/1222.json";
import h8048 from "../../../public/examples/block/8048.json";
import check from "./atria-check.json";
import { buildSee, detectBeats, findAtria, heartPlan, heartStateAt, lostBeats, variantsFrom, type AtriaFound, type SeeData } from "./index";

type Ok = Extract<SeeData, { ok: true }>;
interface Stored { fs: number; leads: string[]; uv: number[][] }
const open = (d: Stored, codes: string[], change?: (uv: number[][]) => void): Ok => buildSee(analysis(d, codes, change)) as Ok;
const analysis = (d: Stored, codes: string[], change?: (uv: number[][]) => void) => {
  const uv = d.uv.map((l) => l.slice()); change?.(uv);
  return { display: { fs: d.fs, leads: d.leads, units: "uV", signal: uv[0].map((_, i) => uv.map((l) => l[i])) } as never, measurements: { ok: false } as never,
    diagnosis: { status: "ok", statements: codes.map((code) => ({ code, call: "likely" }) as Statement) } as never };
};
const told = (a: AtriaFound) => a.waves.map((w) => w.prMs ?? "lost");

describe("every P wave, one by one, on real recordings", () => {
  it("Wenckebach: the PR grows, the beat is lost, and it starts again", () => {
    const a = open(h1222, ["2AVB"]).atria!, t = told(a), at = t.indexOf("lost"), again = t.indexOf("lost", at + 1);
    expect(t.filter((x) => x === "lost")).toHaveLength(2);
    for (const run of [t.slice(0, at), t.slice(at + 1, again)] as number[][]) {
      expect(run).toHaveLength(3);
      expect(run[1]).toBeGreaterThan(run[0] + 50); expect(run[2]).toBeGreaterThan(run[1] + 15);
    }
    // the upper chambers never miss: every step from one P wave to the next is the same
    const steps = a.waves.slice(1).map((w, i) => w.t - a.waves[i].t);
    for (const s of steps) expect(Math.abs(s * 1000 - a.ppMs)).toBeLessThan(80);
  });

  it("3:1 block: two lost for each that gets through, the one hidden in the T wave included", () => {
    const see = open(h8048, ["2AVB"]), t = told(see.atria!);
    expect(t).toHaveLength(16);
    t.forEach((x, i) => expect(x === "lost", `signal ${i + 1}`).toBe(i % 3 !== 0));
    // the first of each pair sits on the T wave of the beat before
    const hidden = see.atria!.waves[1].t, beat = see.rhythm.beats[0].t;
    expect((hidden - beat) * 1000).toBeLessThan(see.timings.tOff);
    expect(60000 / see.atria!.ppMs).toBeGreaterThan(108); expect(60000 / see.atria!.ppMs).toBeLessThan(118);   // the report says 111 a minute
  });

  it("a normal heart loses none, and each beat has a P wave of its own", () => {
    const s = buildSee(normal as never) as Ok, a = findAtria(s.set, s.rhythm, s.mb, s.timings) as AtriaFound;
    expect(a.ok).toBe(true); expect(told(a)).not.toContain("lost"); expect(a.led / a.asked).toBeGreaterThan(0.9);
  });

  it("without P waves there is nothing to find: it says so", () => {
    // the same recording with everything between the beats flattened, as fibrillation leaves no P wave
    const s = open(h1222, []), q = s.rhythm.beats.map((b) => b.sample);
    const flat = open(h1222, [], (uv) => uv.forEach((l) => { for (let i = 0; i < l.length; i++) if (!q.some((r) => i > r - 14 && i < r + 110)) l[i] = Math.round(12 * Math.sin(i * 0.9)); }));
    expect(findAtria(flat.set, flat.rhythm, flat.mb, flat.timings)).toEqual({ ok: false, problem: "no-p" });
  });

  it("the check it was built against, in short", () => {
    const { ludb, isp, ispTest } = check;
    expect(ludb.precision).toBeGreaterThan(0.99); expect(ludb.wrongLone).toBe(0); expect(ludb.withoutP.refused).toBe(ludb.withoutP.records);
    expect(isp.records).toBeGreaterThan(400); expect(isp.sensitivity).toBeGreaterThan(0.97); expect(isp.precision).toBeGreaterThan(0.98); expect(isp.beats.found / isp.beats.marked).toBeGreaterThan(0.998);
    // the part read once, at the end: as good, or the rest was only learned by heart
    expect(ispTest.sensitivity).toBeGreaterThan(0.96); expect(ispTest.precision).toBeGreaterThan(0.98); expect(ispTest.wrongLone).toBe(0); expect(ispTest.withoutP.refused).toBe(ispTest.withoutP.records);
  });
});

describe("the pauses stay pauses", () => {
  it("1222 has eight beats, and none inside either pause", () => {   // what keeps noise out of them: signal.test.ts
    const beats = detectBeats(open(h1222, []).set).map((i) => i / h1222.fs);
    expect(beats).toHaveLength(8); expect(beats.some((t) => (t > 2.8 && t < 4.4) || (t > 7 && t < 8.5))).toBe(false);
  });
});

describe("the way through, around the lost ones", () => {
  it("grows until one is lost, or stays the same", () => {
    expect(open(h1222, ["2AVB"]).atria).toMatchObject({ way: "growing", row: 1 });
    expect(open(h8048, ["2AVB"]).atria).toMatchObject({ way: "same", row: 2 });
  });
  it("called both second-degree and complete: signals getting through in step mean it isn't complete", () => {
    expect(open(h8048, ["2AVB", "3AVB"]).variants).toEqual(["avb2"]);
    // called complete only: the trace is not asked, and the call stands
    expect(open(h8048, ["3AVB"]).variants).toEqual(["avb3"]); expect(open(h8048, ["3AVB"]).atria).toBeNull();
  });
  it("asks the doctor about the lost beats, in place of the model's weaker question", () => {
    const q = (plain: string, based_on: string) => ({ text: plain, plain, based_on, citations: [] }), a = analysis(h1222, ["2AVB"]), l = lostBeats(a)!;
    const res = { language: "en" as const, note: "", questions: [q("d", "possible:2AVB"), q("e", "symptoms"), q("t", "today:heart_rate")] };
    expect(askInOrder(res, a as never)).toEqual({ all: ["t", lostQuestion(l), "e"], first: ["t", lostQuestion(l)] });
    expect(lostQuestion(l)).toBe(`On the trace, ${l.lost} of the ${l.of} signals from the upper chambers have no beat after them. Could you check this ECG for a heart block (AV block)?`);
    expect(lostQuestion({ ...l, lost: 1 })).toContain("one of the");
    expect(askInOrder(res, analysis(h1222, []) as never).all).toEqual(["t", "d", "e"]);
  });
  it("fibrillation has no P waves to lose", () => { for (const c of ["AFIB", "AFLT"]) expect(open(h1222, ["2AVB", c]).atria).toBeNull(); });
  it("lostBeats: the count, the times and the rate with its pauses, once per reading; null without the call", () => {
    const a = analysis(h1222, ["2AVB"]), l = lostBeats(a)!;
    expect(l).toMatchObject({ lost: 2, of: 10, seconds: 10, way: "growing", row: 1, rate: 45 }); expect(l.told.filter((x) => x === "lost")).toHaveLength(2);
    expect(lostBeats(a)).toBe(l); expect(lostBeats(analysis(h1222, []))).toBeNull(); expect(lostBeats(analysis(h8048, ["2AVB"]))!.rate).toBe(37);
  });
});

describe("when the heart may show a beat going missing", () => {
  it("needs the call and the lost signal, both", () => {
    expect(open(h1222, ["2AVB"]).variants).toContain("avb2");
    expect(open(h1222, []).atria).toBeNull();
    const n = buildSee({ ...(normal as object), diagnosis: { status: "ok", statements: [{ code: "2AVB", call: "likely" }] } } as never) as Ok;
    expect(n.atria).toBeNull(); expect(n.variants).not.toContain("avb2");
    expect(variantsFrom([{ code: "3AVB", call: "likely" }, { code: "2AVB", call: "likely" }] as Statement[]).variants).toEqual(["avb3"]);
  });
  it("not from two leads, and not in a paced heart", () => {
    const two = { fs: h1222.fs, leads: ["II", "V1"], uv: ["II", "V1"].map((l) => h1222.uv[h1222.leads.indexOf(l)]) };
    expect(open(two, ["2AVB"]).atria).toBeNull(); expect(open(two, ["2AVB"]).variants).not.toContain("avb2");
    expect(open(h1222, ["2AVB", "PACE"]).atria).toBeNull(); expect(open(h1222, ["2AVB", "PACE"]).variants).toEqual(["paced"]);
  });
  it("lights the upper chambers and the gate, and leaves the lower ones dark", () => {
    const s = open(h1222, ["2AVB"]), t = { ...s.timings, pOn: -330, pOff: -230 }, p = heartPlan(t, ["avb2"], { start: -500, end: 600 }, "stopped");
    expect(p.stopped).toBe(true);
    expect(heartStateAt(p, -200).ra).toBeGreaterThan(0.9); expect(heartStateAt(p, -150).av).toBeGreaterThan(0.9);
    for (let ms = -500; ms <= 600; ms += 10) { const h = heartStateAt(p, ms); expect(Math.max(h.his, h.lv, h.rv, h.septum, h.lbb, h.rbb)).toBe(0); }
  });
});
