import { describe, expect, it } from "vitest";
import { answerOf } from "./answer";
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
  it("gives no verdict without calibrated cut-offs, and none when refused", () => {
    expect(answerOf(d([st("NORM", "Normal ECG", null)])).kind).toBe("uncalled");
    expect(answerOf((refused as unknown as { diagnosis: Diagnosis }).diagnosis).kind).toBe("refused");
  });
});
