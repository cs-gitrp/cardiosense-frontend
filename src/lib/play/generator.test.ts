import { describe, expect, it } from "vitest";
import { DOWER, INVERSE_DOWER, INDEPENDENT, LEADS_12, toEight, twelveFromEight, vectorFromEight } from "./dower";
import { DEFAULTS, LIMITS, beatShape, generate, qtcOf, schedule, stExtremes, toCsv, type PlayParams } from "./generator";

/**
 * A simple interval detector, independent of the generator's internals: it sees only the 12 leads.
 * The leads go back to the heart vector with the inverse Dower matrix; the QRS is where the vector moves fast (spatial
 * velocity above 6% of its peak, the fraction the API tunes against GE 12SL); P onset and T end are where the vector's
 * length rises above / falls below 4.4% of that wave's peak (exp(-3.125), the generator's edge convention).
 */
function measure(g: ReturnType<typeof generate>, beatAt: number) {
  const fs = g.fs;
  const idx = (name: string) => LEADS_12.indexOf(name as (typeof LEADS_12)[number]);
  const eight = INDEPENDENT.map((l) => g.data[idx(l)]);
  const vec = (i: number) => vectorFromEight(eight.map((c) => c[i]));
  const len = (i: number) => Math.hypot(...vec(i));
  const sv = (i: number) => { const a = vec(i - 1), b = vec(i + 1); return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); };
  const at = Math.round(beatAt * fs);
  const ms = (i: number) => ((i - at) / fs) * 1000;
  // QRS: the fastest movement within 250 ms after the scheduled onset
  let pk = at;
  for (let i = at - 10; i < at + 0.25 * fs; i++) if (sv(i) > sv(pk)) pk = i;
  const thr = 0.06 * sv(pk);
  const gap = Math.round(0.012 * fs); // a dip shorter than 12 ms does not end the QRS
  const walk = (from: number, dir: 1 | -1) => {
    let e = from, quiet = 0;
    for (let i = from; quiet <= gap; i += dir) { if (sv(i) > thr) { e = i; quiet = 0; } else quiet++; }
    return e;
  };
  const qOn = walk(pk, -1);
  const qOff = walk(pk, 1);
  // T: the longest vector after the QRS, then forward to 4.4% of it
  let tp = qOff + Math.round(0.06 * fs);
  for (let i = tp; i < qOff + 0.6 * fs; i++) if (len(i) > len(tp)) tp = i;
  let tEnd = tp;
  while (len(tEnd) > 0.044 * len(tp)) tEnd++;
  // P: the longest vector in the 320 ms before the QRS (stopping 30 ms short), then back to 4.4% of it
  let pp = qOn - Math.round(0.03 * fs);
  for (let i = pp; i > qOn - 0.32 * fs; i--) if (len(i) > len(pp)) pp = i;
  let pOn = pp;
  while (len(pOn) > 0.044 * len(pp)) pOn--;
  return { pr: ms(qOn) - ms(pOn), qrs: ms(qOff) - ms(qOn), qt: ms(tEnd) - ms(qOn), qOn: ms(qOn), p: len(pp) };
}

const quiet = { noise: false } as const;
const mid = (p: PlayParams) => schedule(p, 10).filter((b) => b.kind === "normal" && b.at > 3)[0].at;

describe("Dower and inverse Dower (Dower 1980; Edenbrandt & Pahlm 1988)", () => {
  it("the inverse is the least-squares inverse of the forward matrix, to the printed three decimals", () => {
    for (let r = 0; r < 3; r++) {
      const row = [INVERSE_DOWER.X, INVERSE_DOWER.Y, INVERSE_DOWER.Z][r];
      for (let c = 0; c < 3; c++) {
        const v = row.reduce((s, k, i) => s + k * DOWER[i][c], 0);
        expect(Math.abs(v - (r === c ? 1 : 0))).toBeLessThan(2.5e-3);
      }
    }
  });
  it("keeps the published coefficients (spot checks against both papers' tables)", () => {
    expect(DOWER[0]).toEqual([0.632, -0.235, 0.059]);
    expect(DOWER[3]).toEqual([0.044, 0.164, -1.387]);
    expect(DOWER[7]).toEqual([0.831, 0.076, 0.23]);
    expect(INVERSE_DOWER.X).toEqual([0.156, -0.01, -0.172, -0.074, 0.122, 0.231, 0.239, 0.194]);
    expect(INVERSE_DOWER.Y[1]).toBe(0.887);
    expect(INVERSE_DOWER.Z[3]).toBe(-0.31);
  });
  it("a vector goes to the leads and comes back", () => {
    const v: [number, number, number] = [0.7, 1.1, -0.4];
    const back = vectorFromEight(toEight(v));
    back.forEach((b, i) => expect(b).toBeCloseTo(v[i], 2));
  });
  it("derives the limb leads by Einthoven and Goldberger", () => {
    const l = twelveFromEight([1, 2, 0, 0, 0, 0, 0, 0]);
    expect(l.slice(0, 6)).toEqual([1, 2, 1, -1.5, 0, 1.5]);
  });
});

describe("generator", () => {
  it("makes 10 s of 12 leads at 500 Hz and at 100 Hz, in mV", () => {
    for (const fs of [500, 100]) {
      const g = generate(DEFAULTS, { fs });
      expect(g.n).toBe(10 * fs);
      expect(g.data).toHaveLength(12);
      const ii = g.data[1];
      const max = Math.max(...Array.from(ii));
      expect(max).toBeGreaterThan(0.6);
      expect(max).toBeLessThan(2.5);
    }
  });
  it("is pure: the same settings give the same samples", () => {
    expect(generate(DEFAULTS).data[7]).toEqual(generate(DEFAULTS).data[7]);
  });
  it("draws as many beats as the heart rate says", () => {
    for (const hr of [50, 70, 120]) {
      const n = schedule({ ...DEFAULTS, hr }, 10).filter((b) => b.at >= 0 && b.at < 10).length;
      expect(Math.abs(n - (hr / 60) * 10)).toBeLessThanOrEqual(1);
    }
  });
  it("adds only a little noise", () => {
    const a = generate(DEFAULTS), b = generate(DEFAULTS, quiet);
    let s = 0;
    for (let i = 0; i < a.n; i++) s += (a.data[6][i] - b.data[6][i]) ** 2;
    const rms = Math.sqrt(s / a.n);
    expect(rms).toBeGreaterThan(0.005);
    expect(rms).toBeLessThan(0.05);
  });

  const cases: [string, Partial<PlayParams>][] = [
    ["normal", {}],
    ["long PR", { pr: 280 }],
    ["short PR", { pr: 120 }],
    ["narrow QRS", { qrs: 76 }],
    ["wide QRS, right bundle", { qrs: 150, bundle: "right" }],
    ["wide QRS, left bundle", { qrs: 160, bundle: "left" }],
    ["wide QRS, no bundle pattern", { qrs: 130, bundle: "none" }],
    ["long QT", { qt: 500 }],
    ["short QT", { qt: 320 }],
    ["left axis", { axis: -45 }],
    ["right axis", { axis: 120 }],
    ["ST up", { st: 0.2 }],
  ];
  it.each(cases)("measures back PR, QRS and QT within tolerance: %s", (_, over) => {
    const p = { ...DEFAULTS, ...over };
    const g = generate(p, quiet);
    const m = measure(g, mid(p));
    expect(Math.abs(m.qrs - p.qrs), `QRS ${m.qrs.toFixed(0)} vs ${p.qrs}`).toBeLessThanOrEqual(12);
    expect(Math.abs(m.qt - p.qt), `QT ${m.qt.toFixed(0)} vs ${p.qt}`).toBeLessThanOrEqual(15);
    expect(Math.abs(m.pr - p.pr), `PR ${m.pr.toFixed(0)} vs ${p.pr}`).toBeLessThanOrEqual(15);
  });

  it("puts the frontal axis where the slider says (net QRS area in I and aVF)", () => {
    for (const axis of [-60, 0, 50, 90, 150]) {
      for (const bundle of ["none", "right", "left"] as const) {
        const p = { ...DEFAULTS, axis, bundle, qrs: bundle === "none" ? 92 : 150 };
        const g = generate(p, { ...quiet, fs: 500 });
        const at = Math.round(mid(p) * 500);
        let I = 0, aVF = 0;
        for (let i = at; i <= at + Math.round((p.qrs / 1000) * 500); i++) { I += g.data[0][i]; aVF += g.data[5][i]; }
        const got = (Math.atan2(aVF, I) * 180) / Math.PI;
        const d = Math.abs(((got - axis + 540) % 360) - 180);
        expect(d, `${bundle} ${axis}: ${got.toFixed(1)}`).toBeLessThan(8);
      }
    }
  });

  it("shows the textbook signs of each bundle branch delay", () => {
    const v = (p: PlayParams, lead: string, fromMs: number, toMs: number) => {
      const g = generate(p, quiet);
      const at = mid(p);
      const c = g.data[LEADS_12.indexOf(lead as (typeof LEADS_12)[number])];
      let lo = Infinity, hi = -Infinity;
      for (let i = Math.round((at + fromMs / 1000) * 500); i <= Math.round((at + toMs / 1000) * 500); i++) { lo = Math.min(lo, c[i]); hi = Math.max(hi, c[i]); }
      return { lo, hi };
    };
    const rbbb = { ...DEFAULTS, qrs: 150, bundle: "right" as const };
    expect(v(rbbb, "V1", 100, 150).hi).toBeGreaterThan(0.3); // late R' in V1
    expect(v(rbbb, "I", 100, 150).lo).toBeLessThan(-0.2); // wide S in I
    const lbbb = { ...DEFAULTS, qrs: 160, bundle: "left" as const };
    expect(v(lbbb, "V1", 0, 160).hi).toBeLessThan(0.15); // no R in V1: QS
    expect(v(lbbb, "V6", 0, 30).lo).toBeGreaterThan(-0.03); // no septal q in V6
    expect(v(lbbb, "V6", 250, 380).lo).toBeLessThan(-0.15); // T against the QRS in V6
  });

  it("has no P waves in the irregular rhythm, and irregular spacing", () => {
    const p = { ...DEFAULTS, rhythm: "af" as const };
    expect(beatShape(p).pOn).toBeNull();
    const at = schedule(p, 10).map((b) => b.at);
    const rr = at.slice(1).map((t, i) => t - at[i]);
    const mean = rr.reduce((s, x) => s + x, 0) / rr.length;
    const sd = Math.sqrt(rr.reduce((s, x) => s + (x - mean) ** 2, 0) / rr.length);
    expect(sd / mean).toBeGreaterThan(0.12);
  });

  it("makes early beats early, with a pause after", () => {
    const b = schedule({ ...DEFAULTS, rhythm: "early" }, 10);
    const k = b.findIndex((x) => x.kind === "pvc" && x.at > 1);
    const rr = 60 / DEFAULTS.hr;
    expect(b[k].at - b[k - 1].at).toBeLessThan(0.75 * rr);
    expect(b[k + 1].at - b[k].at).toBeGreaterThan(1.2 * rr);
  });

  it("moves the ST segment with the ST slider", () => {
    expect(stExtremes({ ...DEFAULTS, st: 0.3 }).up - stExtremes(DEFAULTS).up).toBeGreaterThan(0.25);
    expect(stExtremes({ ...DEFAULTS, st: -0.3 }).down - stExtremes(DEFAULTS).down).toBeLessThan(-0.25);
  });

  it("computes QTc by Bazett", () => {
    expect(qtcOf({ qt: 400, hr: 60 })).toBeCloseTo(400);
    expect(qtcOf({ qt: 400, hr: 120 })).toBeCloseTo(400 / Math.sqrt(0.5));
  });

  it("clamps out-of-range settings to the slider limits", () => {
    const g = generate({ ...DEFAULTS, hr: 9999, qrs: -5 }, { fs: 100 });
    expect(g.beats.filter((b) => b.at >= 0 && b.at < 10).length).toBeLessThanOrEqual(Math.ceil((LIMITS.hr[1] / 60) * 10) + 1);
  });

  it("writes CSV that parses back to the same float32 values", () => {
    const g = generate(DEFAULTS, { fs: 100, seconds: 3 });
    const lines = toCsv(g).trim().split("\n");
    expect(lines[0]).toBe(LEADS_12.join(","));
    expect(lines).toHaveLength(301);
    const row = lines[150].split(",").map(Number);
    row.forEach((v, j) => expect(Math.fround(v)).toBe(g.data[j][149]));
  });
});
