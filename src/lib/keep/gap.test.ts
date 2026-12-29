import { describe, expect, it } from "vitest";
import { ROUNDING, called, groups, pairs, tAt, tCdf } from "./gap";

describe("Student's t", () => {
  // the 0.975 column of the printed table
  it.each([[1, 12.706], [2, 4.303], [3, 3.182], [4, 2.776], [5, 2.571], [8, 2.306], [10, 2.228], [22, 2.074], [30, 2.042], [120, 1.98]])("df %i gives %f", (df, t) => {
    expect(tAt(0.975, df)).toBeCloseTo(t, 3);
  });
  it("is symmetric, and works between whole degrees of freedom", () => {
    expect(tCdf(0, 7)).toBeCloseTo(0.5, 10);
    expect(tCdf(-1.3, 7) + tCdf(1.3, 7)).toBeCloseTo(1, 10);
    const t = tAt(0.975, 4.5);
    expect(t).toBeLessThan(tAt(0.975, 4));
    expect(t).toBeGreaterThan(tAt(0.975, 5));
  });
});

describe("two groups (Welch)", () => {
  // both answers below are SciPy's, to its last printed digits: ttest_ind(x, y, equal_var=False) and ttest_rel
  it("matches SciPy", () => {
    const g = groups([64, 82, 94, 92, 85], [60, 53, 58, 57, 57])!;
    expect(g.df).toBeCloseTo(4.365944745996052, 9);
    expect(g.lo).toBeCloseTo(11.766160290556941, 8);
    expect(g.hi).toBeCloseTo(41.03383970944307, 8);
    const p = pairs([63, 75, 70, 84, 73], [58, 71, 64, 80, 67])!;
    expect(p.lo).toBeCloseTo(3.7583360017962333, 8);
    expect(p.hi).toBeCloseTo(6.241663998203767, 8);
  });
  it("turning the two sides round turns the answer round, and nothing else", () => {
    const g = groups([70, 74, 71, 79, 75], [82, 80, 91, 85, 84])!, r = groups([82, 80, 91, 85, 84], [70, 74, 71, 79, 75])!;
    expect(r.gap).toBeCloseTo(-g.gap, 10);
    expect(r.lo).toBeCloseTo(-g.hi, 10);
    expect([called(g), called(r)]).toEqual(["lower", "higher"]);
  });
  it("calls nothing when zero is inside the interval", () => expect(called(groups([70, 90, 60, 80, 75], [72, 88, 66, 79, 81])!)).toBeNull());
  it("equal readings still carry the rounding: never a perfectly sure answer", () => {
    const g = groups([72, 72, 72], [72, 72, 72])!;
    expect(g.hi).toBeGreaterThan(Math.sqrt(ROUNDING));
    expect(called(g)).toBeNull();
  });
  it("has nothing to say from one reading", () => expect(groups([70], [80, 81, 82])).toBeNull());
});

describe("same-day pairs", () => {
  it("sees a steady difference that two groups would lose in the day-to-day spread", () => {
    const before = [58, 71, 64, 80, 67], after = [63, 75, 70, 84, 73];
    expect(called(pairs(after, before)!)).toBe("higher");
    expect(called(groups(after, before)!)).toBeNull();
  });
  it("needs both halves of every day", () => expect(pairs([70, 71], [70])).toBeNull());
});
