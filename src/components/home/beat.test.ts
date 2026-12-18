import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { decodeLead, makeClock, type Recording } from "./beat";

const rec = JSON.parse(readFileSync("public/home/recording.json", "utf8")) as Recording;
const clock = makeClock(rec);

describe("home clock, from the stored real reading", () => {
  it("decodes ten seconds of lead II at the recording's rate", () => {
    const ii = decodeLead(rec.II);
    expect(ii.length).toBe(5000);
    expect(clock.T).toBe(10000);
    // the R peaks the page beats on are real local maxima of lead II
    for (const i of rec.r) expect(ii[i]).toBeGreaterThan(0.5 * Math.max(...Array.from(ii)));
  });

  it("names the phase from the measured boundaries, not made-up ones", () => {
    const r = clock.R[3];
    expect(clock.beatAt(r).key).toBe("qrs");
    expect(clock.beatAt(r + rec.m.fromR.qrs_off + 20).key).toBe("stt");
    expect(clock.beatAt(r + rec.m.fromR.t_off + 60).key).toBe("rest");
    expect(clock.beatAt(r - 150).key).toBe("pr"); // between P onset (-220 ms) and QRS onset (-41 ms)
  });

  it("squeezes the atria before the ventricles", () => {
    const r = clock.R[5];
    expect(clock.beatAt(r - 100).atria).toBeGreaterThan(0.3);
    expect(clock.beatAt(r - 100).vent).toBe(0);
    expect(clock.beatAt(r + 200).vent).toBeGreaterThan(0.9);
    expect(clock.beatAt(r + 200).atria).toBe(0);
  });

  it("loops the 10 s recording without losing a beat", () => {
    const t = 3 * clock.T + clock.R[0];
    expect(clock.beatAt(t).beatIdx).toBe(0);
    expect(clock.nearestR(t + 30)).toBeCloseTo(t, 5);
    expect(clock.nearestR(2 * clock.T - 5)).toBeCloseTo(2 * clock.T + clock.R[0], 5);
  });
});
