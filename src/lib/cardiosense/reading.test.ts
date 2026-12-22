import { describe, expect, it } from "vitest";
import caution from "./fixtures/caution.json";
import form from "./fixtures/form.json";
import norm from "./fixtures/norm.json";
import refused from "./fixtures/refused.json";
import routed from "./fixtures/routed.json";
import {
  checkUpload,
  clinicalPayload,
  fieldSpec,
  groupCalls,
  measurementRows,
  pct,
  recordingFacts,
  splitNotes,
  statusCopy,
} from "./reading";
import type { Analysis, ClinicalForm } from "./types";

const N = norm as unknown as Analysis;
const R = routed as unknown as Analysis;
const C = caution as unknown as Analysis;
const X = refused as unknown as Analysis;
const F = form as unknown as ClinicalForm;

describe("groupCalls", () => {
  it("puts all 71 real statements in exactly one group, most probable first", () => {
    const g = groupCalls(N.diagnosis.statements);
    const total = g.likely.length + g.cantTell.length + g.unlikely.length + g.uncalled.length;
    expect(total).toBe(N.diagnosis.statements.length);
    expect(total).toBe(71);
    expect(g.likely.map((s) => s.code)).toEqual(expect.arrayContaining(["SR", "NORM"]));
    for (const grp of [g.likely, g.cantTell, g.unlikely]) {
      for (let i = 1; i < grp.length; i++) expect(grp[i - 1].probability).toBeGreaterThanOrEqual(grp[i].probability);
    }
  });

  it("keeps statements without a call apart", () => {
    const g = groupCalls([{ code: "A", name: "a", probability: 0.4, call: null, threshold: null, flagged: false, test_auc: null }]);
    expect(g.uncalled).toHaveLength(1);
    expect(g.likely).toHaveLength(0);
  });
});

describe("pct", () => {
  it("never claims certainty", () => {
    expect(pct(0)).toBe("<1%");
    expect(pct(0.004)).toBe("<1%");
    expect(pct(0.5)).toBe("50%");
    expect(pct(0.999)).toBe(">99%");
    expect(pct(null)).toBe("–");
    expect(pct(Number.NaN)).toBe("–");
  });
});

describe("status and notes", () => {
  it("says what happened", () => {
    expect(statusCopy(N.diagnosis).tone).toBe("ok");
    expect(statusCopy(C.diagnosis).tone).toBe("caution");
    const s = statusCopy(X.diagnosis);
    expect(s.tone).toBe("refused");
    expect(s.detail).toMatch(/too poor/);
  });

  it("pulls the routing explanation out of the notes", () => {
    const r = splitNotes(R.diagnosis);
    expect(R.diagnosis.routing?.from).toBe("ptbxl71-combined");
    expect(r.routing).toMatch(/^Baseline wander measured at 0\.46 mV/);
    expect(r.notes.some((n) => n.startsWith("Baseline wander measured"))).toBe(false);
    expect(splitNotes(N.diagnosis)).toEqual({ routing: null, notes: [] });
  });

  it("drops the closing 'extra care' line, which the caution status already says", () => {
    const r = splitNotes(C.diagnosis);
    expect(C.diagnosis.notes).toContain("Read these results with extra care.");
    expect(r.notes).not.toContain("Read these results with extra care.");
    expect(r.notes.length).toBeGreaterThan(0);
  });
});

describe("measurementRows", () => {
  it("shows the real measurements with source and spread", () => {
    const rows = measurementRows(N.measurements, null);
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.hr.value).toBe("65");
    expect(by.hr.outside).toBe(false);
    expect(by.pr.source).toBe("learned");
    expect(by.pr.plusMinus).toMatch(/^±\d+$/);
    expect(by.qtcb.usual).toBe("under 460");
    expect(measurementRows({ ...N.measurements, heart_rate_bpm: 120 }, "male").find((r) => r.key === "hr")?.outside).toBe(true);
    expect(measurementRows(N.measurements, "male").find((r) => r.key === "qtcb")?.usual).toBe("under 450");
  });

  it("shows nothing when measuring failed", () => {
    expect(measurementRows({ ok: false, reason: "x" })).toEqual([]);
  });
});

describe("checkUpload", () => {
  const f = (name: string, size = 1000) => ({ name, size });
  it("accepts a WFDB pair and the other formats", () => {
    expect(checkUpload([f("a.hea"), f("a.dat")])).toEqual({ ok: true, warning: null });
    expect(checkUpload([f("rec.CSV")])).toEqual({ ok: true, warning: null });
    expect(checkUpload([f("x.edf")]).ok).toBe(true);
  });
  it("sends pictures to the photo reader, never to the file reader", () => {
    const r = checkUpload([f("photo.TIFF")]);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.kind).toBe("image");
    expect(r.ok === false && r.message).toMatch(/photo reader/i);
  });
  it("names unsupported files, the size limit, and a header without its data", () => {
    const u = checkUpload([f("a.docx")]);
    expect(u.ok === false && u.message).toMatch(/a\.docx/);
    for (const n of ["muse.xml", "ECG.DCM"]) expect(checkUpload([f(n)]).ok).toBe(true);
    expect(checkUpload([f("a.csv", 26 * 1024 * 1024)]).ok).toBe(false);
    const lonely = checkUpload([f("rec.hea")]);
    expect(lonely.ok && lonely.warning).toMatch(/rec\.hea/);
    expect(checkUpload([]).ok).toBe(false);
  });
});

describe("clinical form", () => {
  it("reads every real field as choices or a number range", () => {
    const specs = Object.fromEntries(F.fields.map((x) => [x.form_field, fieldSpec(x)]));
    expect(specs.sex).toEqual({ type: "choice", options: [{ code: "0", label: "female" }, { code: "1", label: "male" }] });
    expect(specs.chest_pain.type === "choice" && specs.chest_pain.options.map((o) => o.label)).toEqual([
      "typical angina", "atypical angina", "non-anginal pain", "asymptomatic",
    ]);
    expect(specs.age).toEqual({ type: "number", min: 18, max: 100, unit: "years" });
    expect(specs.st_depression).toEqual({ type: "number", min: -5, max: 10, unit: "mm" });
    expect(specs.thallium_scan.type === "choice" && specs.thallium_scan.options[2]).toEqual({ code: "7", label: "reversible defect" });
  });

  it("sends labels and numbers, leaving out empty answers", () => {
    const used = F.fields.filter((x) => x.used_by_model);
    expect(used.map((x) => x.form_field)).toEqual(["age", "sex", "chest_pain", "max_heart_rate", "exercise_angina", "st_depression"]);
    expect(clinicalPayload(used, { age: " 58 ", sex: "male", chest_pain: "asymptomatic", st_depression: "", max_heart_rate: "125" }))
      .toEqual({ age: 58, sex: "male", chest_pain: "asymptomatic", max_heart_rate: 125 });
  });
});

describe("recordingFacts", () => {
  it("summarises the recording", () => {
    expect(recordingFacts(N)).toEqual({ source: "WFDB record", seconds: "10 s", fs: "500 Hz", leads: "12 of 12" });
  });
});
