import { describe, expect, it } from "vitest";
import { TILES_X, TILES_Y } from "./checks";
import { FAST_MS, Pace, SLOW_MS } from "./engine";
import { LEADS } from "./layouts";
import { makeReport, uncheckedReport } from "./report";
import { HINT_MS, HOLD_MS, judge, readOutputs, startFlow, step, TENDS_SHOW, TENDS_TEXT, type Flow, type Verdict } from "./score";
import { bundle, model, reading } from "./testreading";

describe("one hint, about the worst problem", () => {
  it("a good frame is ready, with or without a model", () => {
    for (const v of [judge(reading(), null, null), judge(reading(), model(), bundle)]) { expect(v.ready).toBe(true); expect(v.quality).toBe(1); expect(v.worst).toBe("hold"); }
  });
  it("no page comes before everything else", () => {
    const v = judge(reading({ page: 0, sharp: 0, light: 0.1 }, { page: null }), null, null);
    expect(v.worst).toBe("find");
    expect(v.ready).toBe(false);
  });
  it.each([["near", "near"], ["sharp", "sharp"], ["light", "dark"], ["steady", "steady"], ["level", "level"], ["shadow", "shadow"], ["whole", "whole"], ["upright", "upright"]] as const)("%s -> %s", (c, code) => {
    const v = judge(reading({ [c]: 0.2 }), null, null);
    expect(v.worst).toBe(code);
    expect(v.quality).toBeLessThan(0.95);
    expect(v.hint.text.length).toBeGreaterThan(5);
  });
  it("clearly worse wins, near ties go to framing", () => {
    expect(judge(reading({ near: 0.45, light: 0.05 }), null, null).worst).toBe("dark");
    expect(judge(reading({ near: 0.2, light: 0.15 }), null, null).worst).toBe("near");
  });
  it("names the leads under glare when the layout is known, the place when it is not", () => {
    const r = reading({ glare: 0.1 });
    for (let y = 0; y < TILES_Y / 3; y++) for (let x = TILES_X * 0.5; x < TILES_X * 0.75; x++) r.light!.tiles[y * TILES_X + x] = 1; // third column, top row of a 3x4
    r.light!.glare = 0.08;
    const v = judge(r, model(), bundle);
    expect(v.leads).toEqual(["V1"]);
    expect(v.hint.text).toBe("Glare over V1: tilt the phone a little");
    expect(judge(r, null, null).hint.text).toBe("Glare on the top: tilt the phone a little");
  });
  it("a sheet without an ECG grid is not taken", () => {
    const v = judge(reading({}, { grid: null }), null, null);
    expect(v.worst).toBe("notEcg");
    expect(v.ready).toBe(false);
  });
});

describe("the learned score", () => {
  it("never holds a photo back or names a lead: it speaks about kinds of picture, not this photo", () => {
    const v = judge(reading(), model({ pageDb: 2, leadDb: { ...model().leadDb, V2: 0, V3: 1 } }), bundle);
    expect([v.ready, v.worst, v.leads, v.tends]).toEqual([true, "hold", [], true]);
    expect(judge(reading(), model({ pageDb: 9 }), bundle).tends).toBe(false);
  });
  it("has no view when it did not pass, or is about an older view, and the camera does not wait for it", () => {
    const off = { ...bundle, score_ships: false };
    expect(judge(reading(), model({ pageDb: null, leadDb: null }), off)).toMatchObject({ ready: true, tends: null });
    expect(judge(reading({}, { at: 5000 }), model({ pageDb: 2 }), bundle)).toMatchObject({ ready: true, tends: null });
  });
  it("one frame's opinion never shows; a steady one does", () => {
    const low = judge(reading(), model({ pageDb: 2 }), bundle), none = judge(reading(), null, bundle);
    let f = step(startFlow(), low, 0);
    expect(f.tends).toBeLessThan(TENDS_SHOW);
    for (let t = 1; t < 12; t++) f = step(f, t % 2 ? none : low, t * 100);
    expect(f.tends).toBeLessThan(TENDS_SHOW);  // frames without an opinion add nothing
    for (let t = 12; t < 30; t++) f = step(f, low, t * 100);
    expect(f.tends).toBeGreaterThanOrEqual(TENDS_SHOW);
  });
  it("an unsure layout is not shown", () => {
    expect(judge(reading(), model({ sure: 0.5 }), bundle).layout).toBeNull();
    expect(judge(reading(), model(), { ...bundle, layout_ships: false }).layout).toBeNull();
  });
  it("reads a page as turned even when the sheet looks upright, and a tall sheet as upright", () => {
    expect(judge(reading(), model({ turn: 180 }), bundle).worst).toBe("upright");
    expect(judge(reading({ upright: 0.2 }), model({ turn: 0 }), bundle).ready).toBe(true);
  });
  it("page score is the mean over the layout's own leads, and -5 dB for no page", () => {
    const snr = LEADS.map((l) => (l.startsWith("V") ? 10 : 2)), out = { turn: [9, 0, 0, 0], quad: [0, 0, 1, 0, 1, 1, 0, 1], snr };
    expect(readOutputs({ ...out, layout: [9, 0, 0, 0, 0, 0] }, bundle).pageDb).toBeCloseTo(6);
    expect(readOutputs({ ...out, layout: [0, 0, 0, 0, 9, 0] }, bundle).pageDb).toBeCloseTo(10);
    const none = readOutputs({ ...out, layout: [0, 0, 0, 0, 0, 9] }, bundle);
    expect([none.layout, none.pageDb]).toEqual(["none", -5]);
    const hidden = readOutputs({ ...out, layout: [9, 0, 0, 0, 0, 0] }, { ...bundle, score_ships: false });
    expect([hidden.pageDb, hidden.leadDb]).toEqual([null, null]);
  });
});

describe("over time", () => {
  const good: Verdict = judge(reading(), null, null), blur = judge(reading({ sharp: 0.1 }), null, null), far = judge(reading({ near: 0.1 }), null, null);
  const run = (seq: [Verdict, number][]) => seq.reduce<Flow[]>((a, [v, t]) => [...a, step(a[a.length - 1] ?? startFlow(), v, t)], []);
  it("takes the photo only after the hold", () => {
    const f = run(Array.from({ length: 12 }, (_, i) => [good, i * 100]));
    expect(f.findIndex((x) => x.capture) * 100).toBe(HOLD_MS);
  });
  it("one bad frame is forgiven, a bad spell starts again", () => {
    const one = run([[good, 0], [good, 100], [good, 200], [blur, 300], [good, 400], [good, 500], [good, 600], [good, 700]]);
    expect(one[7].capture).toBe(true);
    const spell = run([[good, 0], [good, 100], [good, 300], [blur, 400], [blur, 500], [good, 600], [good, 700], [good, 800]]);
    expect(spell.some((x) => x.capture)).toBe(false);
  });
  it("two slow frames are not a hold", () => {
    expect(run([[good, 0], [good, 900]])[1].capture).toBe(false);
  });
  it("hints do not flicker", () => {
    const f = run([[far, 0], [far, 100], [blur, 200], [far, 300], [blur, 400], [blur, 500], [blur, 600], [blur, 1000]]);
    expect(f.slice(0, 7).map((x) => x.hint.code)).toEqual(Array(7).fill("near"));
    expect(f[7].hint.code).toBe("sharp");
    expect(HINT_MS).toBeLessThan(1000);
  });
});

describe("pace", () => {
  it("drops to 5 a second on a slow device and comes back when it recovers", () => {
    const p = new Pace();
    for (let i = 0; i < 8; i++) p.add(20);
    expect([p.slow, p.wait(20)]).toEqual([false, FAST_MS - 20]);
    for (let i = 0; i < 8; i++) p.add(160);
    expect([p.slow, p.wait(160)]).toEqual([true, SLOW_MS - 160]);
    for (let i = 0; i < 8; i++) p.add(80);
    expect(p.slow).toBe(true);
    for (let i = 0; i < 8; i++) p.add(30);
    expect(p.slow).toBe(false);
  });
});

describe("the report that goes with the photo", () => {
  it("a good photo passes and carries its layout", () => {
    const r = makeReport({ reading: reading(), model: model({ at: 0 }), bundle, how: "auto", source: "video" });
    expect(r).toMatchObject({ version: 1, passed: true, checked: true, warnings: [], layout: "3x4", width: 1920 });
    expect(r.predicted).toMatchObject({ pageDb: 9, thresholdDb: 6 });
    expect(r.note).toBeNull();
  });
  it("a low learned score adds a note about pictures like this one, and fails nothing", () => {
    const r = makeReport({ reading: reading(), model: model({ at: 0, pageDb: 2 }), bundle, how: "auto", source: "video" });
    expect([r.passed, r.warnings, r.note]).toEqual([true, [], TENDS_TEXT]);
  });
  it("an early photo carries every problem, as facts", () => {
    const r = makeReport({ reading: reading({ sharp: 0.1, near: 0.2 }), model: null, bundle: null, how: "manual", source: "video" });
    expect(r.passed).toBe(false);
    expect(r.warnings.map((w) => w.code)).toEqual(["near", "sharp"]);
    expect(r.warnings[1].text).toBe("The photo is blurry.");
    expect([r.layout, r.predicted]).toEqual([null, null]);
  });
  it("a six-lead page is not a layout the reader takes", () => {
    expect(makeReport({ reading: reading(), model: model({ layout: "6x1_limb" }), bundle, how: "auto", source: "video" }).layout).toBeNull();
  });
  it("says when a file was not checked", () => {
    expect(uncheckedReport()).toMatchObject({ checked: false, passed: false, warnings: [] });
  });
});
