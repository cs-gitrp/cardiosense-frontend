import { describe, expect, it } from "vitest";
import caution from "./fixtures/caution.json";
import norm from "./fixtures/norm.json";
import partial from "./fixtures/partial.json";
import refused from "./fixtures/refused.json";
import { TIPS, cleanLeads, explain, problemMarks } from "./explain";
import { en, hinglish } from "../i18n";
import type { Analysis } from "./types";

const A = (x: unknown) => JSON.parse(JSON.stringify(x)) as Analysis;

describe("explain", () => {
  it("gives nothing to explain for a clean reading", () => {
    expect(explain(A(norm))).toEqual([]);
  });
  it("explains a refused flat recording: the refusal first, then which leads are flat, and nothing is clean", () => {
    const a = A(refused);
    const p = explain(a);
    expect(p[0].kind).toBe("unreadable");
    expect(p[0].said).toMatch(/too poor/);
    const flat = p.find((x) => x.kind === "flat")!;
    expect(flat.leads).toEqual(expect.arrayContaining(["I", "II", "III"]));
    expect(cleanLeads(a, p)).toEqual([]);
  });
  it("names the wandering lead and keeps lead II first among the clean ones", () => {
    const a = A(caution);
    const p = explain(a);
    expect(p).toEqual([expect.objectContaining({ kind: "wander", leads: ["V6"] })]);
    const clean = cleanLeads(a, p);
    expect(clean[0]).toBe("II");
    expect(clean).not.toContain("V6");
  });
  it("explains missing chest leads", () => {
    expect(explain(A(partial))).toEqual([expect.objectContaining({ kind: "missing", leads: ["V1", "V2", "V3", "V4", "V5", "V6"] })]);
  });
  it("turns the electrode-swap sentences into swap problems with the server's words kept", () => {
    const a = A(norm);
    a.diagnosis.notes = ["Lead I looks inverted (negative P wave and QRS): the left and right arm electrodes may be swapped (or, rarely, the heart is on the right side)."];
    const p = explain(a);
    expect(p).toEqual([expect.objectContaining({ kind: "swapArms", leads: ["I"] })]);
    expect(p[0].said).toMatch(/left and right arm/);
  });
  it("marks every sample of each problem lead for the viewer, and nothing for missing leads", () => {
    const a = A(caution);
    const marks = problemMarks(a, explain(a));
    expect(marks.map((m) => m.lead)).toEqual(["V6"]);
    expect(marks[0].values.length).toBe(a.display.signal.length);
    expect(problemMarks(A(partial), explain(A(partial)))).toEqual([]);
  });
  it("has a cause and the right number of tips for every kind, in both languages", () => {
    for (const [kind, n] of Object.entries(TIPS)) {
      for (const lang of [en, hinglish]) {
        const w = (lang.why as unknown as Record<string, Record<string, string>>)[kind];
        expect(w?.cause, `${kind}`).toBeTruthy();
        for (let j = 1; j <= n; j++) expect(w[`t${j}`], `${kind}.t${j}`).toBeTruthy();
      }
    }
  });
});
