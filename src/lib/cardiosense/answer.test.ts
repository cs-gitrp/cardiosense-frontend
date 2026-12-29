import { describe, expect, it } from "vitest";
import { answerOf } from "./answer";
import { testingLine } from "./reading";
import type { Call, Diagnosis, Statement } from "./types";
import norm from "./fixtures/norm.json";
import refused from "./fixtures/refused.json";
import routed from "./fixtures/routed.json";

const st = (code: string, name: string, call: Call | null, probability = 0.9): Statement => ({ code, name, probability, call, threshold: 0.5, flagged: true, test_auc: 0.9 });
const d = (statements: Statement[], status: Diagnosis["status"] = "ok") => ({ status, statements }) as Diagnosis;

describe("answerOf", () => {
  it("opens a normal ECG with 'Normal ECG', not its rhythm", () => {
    const a = answerOf((norm as unknown as { diagnosis: Diagnosis }).diagnosis);
    expect([a.kick, a.head]).toEqual(["Likely", "Normal ECG"]);
    expect(a.also.map((s) => s.code)).toContain("SR");
  });
  it("puts what needs attention before a calmer, more probable finding", () => {
    expect(answerOf(d([st("SR", "Sinus rhythm", "likely", 0.99), st("IMI", "Inferior myocardial infarction", "likely", 0.7)])).lead?.code).toBe("IMI");
    expect(answerOf(d([st("IMI", "Inferior myocardial infarction", "likely", 0.7)])).kick).toMatch(/worth a doctor's look/);
  });
  it("names the bundle branch block in the routed demo", () => {
    expect(answerOf((routed as unknown as { diagnosis: Diagnosis }).diagnosis).head).toMatch(/right bundle branch block/i);
  });
  it("never turns can't tell into an answer", () => {
    const a = answerOf(d([st("IMI", "Inferior myocardial infarction", "can't tell", 0.6)]));
    expect(a.kind).toBe("nothing"); expect(a.head).not.toMatch(/normal|infarction/i); expect(a.line).toMatch(/not the same as a normal ECG/);
  });
  it("never lets a 'possible' finding lead the page, and still names it", () => {
    const rare = { ...st("3AVB", "Third-degree AV block", "likely", 0.9), in_testing: { word: "possible" as const, right: 1, calls: 19, share: 0.053, ci95: [0.01, 0.25] as [number, number] } };
    const only = answerOf(d([rare]));
    expect(only.head).not.toMatch(/block/i); expect(only.possible.map((s) => s.code)).toEqual(["3AVB"]);
    const both = answerOf(d([rare, st("SR", "Sinus rhythm", "likely")]));
    expect(both.head).toBe("Sinus rhythm"); expect(both.counts.possible).toBe(1);
    expect(testingLine(rare)).toBe("In testing this was usually a false alarm: right 1 time in 19. Worth asking a doctor about.");
  });
  it("says how sure 'likely' was, and admits when there were too few examples", () => {
    const w = (right: number | null, calls: number | null, share: number | null) => testingLine({ ...st("X", "X", "likely"), in_testing: { word: "likely", right, calls, share, ci95: null } });
    expect(w(24, 34, 0.706)).toBe("When we said likely in testing, it was right 24 times out of 34.");
    expect(w(2, 3, null)).toMatch(/Too few examples/); expect(w(null, null, null)).toBeNull();
  });
  it("gives no verdict without calibrated cut-offs, and none when refused", () => {
    expect(answerOf(d([st("NORM", "Normal ECG", null)])).kind).toBe("uncalled");
    expect(answerOf((refused as unknown as { diagnosis: Diagnosis }).diagnosis).kind).toBe("refused");
  });

  describe("beats that go missing, seen in the trace", () => {
    const avb2 = { ...st("2AVB", "Second degree AV block", "likely", 0.04), in_testing: { word: "possible" as const, right: 1, calls: 8, share: null, ci95: null } };
    const lost = { lost: 2, of: 10, seconds: 10, way: "growing" as const, row: 1, told: [], rate: 45 };
    const today = { version: 2, see_today: [{ code: "RATE_FAST", en: "Fast", hinglish: "Fast", source: null }], unsettled: null, unchecked: null, child: null } as never;
    it("lead the page, with the count and no word of a weaker finding", () => {
      const a = answerOf(d([avb2, st("SR", "Sinus rhythm", "likely", 0.9)]), null, lost);
      expect([a.kind, a.head]).toEqual(["traced", "Beats go missing here."]);
      expect(a.line).toMatch(/^2 of the 10 signals .* had no beat after them in these 10 seconds\. Each one takes longer .* Show it to a doctor soon\. If you faint or nearly faint, call 112\.$/);
      expect(a.possible).toEqual([]); expect(a.also.map((s) => s.code)).toEqual(["SR"]); expect(a.lost).toBeNull();
    });
    it("without the trace, the call alone stays what it was: weak", () => {
      const a = answerOf(d([avb2]), null, null);
      expect(a.kind).toBe("nothing"); expect(a.possible.map((s) => s.code)).toEqual(["2AVB"]);
    });
    it("two lost in a row need a doctor promptly, not soon", () => {
      const a = answerOf(d([avb2]), null, { ...lost, lost: 10, of: 16, way: "same", row: 2 });
      expect(a.kick).toMatch(/prompt/); expect(a.line).toMatch(/Up to 2 are lost in a row\..*promptly.*call 112/); expect(a.line).not.toMatch(/soon|longer/);
    });
    it("one is one", () => { const a = answerOf(d([avb2]), null, { ...lost, lost: 1, of: 7 }); expect(a.head).toBe("A beat goes missing here."); expect(a.line).toMatch(/^1 of the 7 signals .* had no beat after it /); });
    it("give way to what is more urgent, and are still said there", () => {
      const mi = answerOf(d([avb2, st("IMI", "Inferior myocardial infarction", "likely", 0.8)]), null, lost);
      expect(mi.lead?.code).toBe("IMI"); expect(mi.lost?.head).toBe("Beats go missing here."); expect(mi.possible).toEqual([]);
      const now = answerOf(d([avb2]), today, lost);
      expect(now.kind).toBe("today"); expect(now.lost?.line).toMatch(/2 of the 10/);
    });
    it("say nothing on a recording that wasn't read", () => { const a = answerOf(d([], "refused"), null, lost); expect(a.kind).toBe("refused"); expect(a.head).not.toMatch(/missing/); });
  });
});
