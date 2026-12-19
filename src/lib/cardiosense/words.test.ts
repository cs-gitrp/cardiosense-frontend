import { describe, expect, it } from "vitest";
import data from "./call-words.json";
import norm from "./fixtures/norm.json";
import { callWord, howSure, inTesting, splitLikely, wordTotals } from "./words";

const st = (code: string, call: "likely" | "unlikely" | "can't tell" | null = "likely") => ({ code, call });

describe("likely or possible", () => {
  it("has a word and counts for all 71 findings, and the words mean what they say", () => {
    expect(Object.keys(data.findings)).toHaveLength(71);
    for (const s of norm.diagnosis.statements) expect(data.findings).toHaveProperty([s.code]);
    expect(wordTotals.likely.ci95![0]).toBeGreaterThan(0.5);
    expect(wordTotals.possible.ci95![1]).toBeLessThan(0.5);
  });

  it("softens only likely calls of findings that did not earn the word", () => {
    expect([callWord(st("AFIB")), callWord(st("3AVB")), callWord(st("3AVB", "unlikely")), callWord(st("3AVB", "can't tell")), callWord(st("AFIB", null))])
      .toEqual(["likely", "possible", "unlikely", "can't tell", null]);
    expect(callWord(st("SOMETHING_NEW"))).toBe("possible");
    const all = [st("3AVB"), st("AFIB"), st("PVC", "unlikely"), st("LNGQT"), st("NORM")];
    expect(splitLikely(all)).toEqual({ likely: [all[1], all[4]], possible: [all[0], all[3]] });
  });

  it("trusts what the reading itself carries over the stored table", () => {
    const own = { word: "likely" as const, right: 9, calls: 10, share: 0.9, ci95: [0.6, 0.98] as [number, number] };
    expect(callWord({ ...st("3AVB"), in_testing: own })).toBe("likely");
    expect(howSure({ code: "3AVB", in_testing: own })).toBe("When we said likely in testing, it was right 9 times out of 10.");
  });

  it("says how sure in real counts, and nothing where it was not measured", () => {
    expect(howSure(st("3AVB"))).toBe("In testing this was usually a false alarm: right 1 time in 19. Worth asking a doctor about.");
    expect(howSure(st("AFIB"))).toBe("When we said likely in testing, it was right 131 times out of 137.");
    expect(howSure(st("2AVB"))).toBe("Too few examples to judge: it was called 8 times in testing and was right 1 time.");
    expect(howSure(st("AFIB"), false)).toBeNull();
    expect(inTesting(st("AFIB"), false)).toMatchObject({ word: "likely", calls: null });
  });
});
