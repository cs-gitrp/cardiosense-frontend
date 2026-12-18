import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv, parseScpCodes, slugFor as scriptSlug } from "../../../../scripts/atlas-lib.mjs";
import { EXAMPLES, MODEL_TEST, PREVALENCE, examplesFor, firstSentence, per100 } from "./atlas";
import { FINDINGS } from "./library";
import { ALL_SLUGS, codeForSlug, learnHref, slugFor } from "./slug";

const PUBLIC = join(__dirname, "../../../../public");
const codes = FINDINGS.map((f) => f.code);

describe("atlas slugs", () => {
  it("gives every one of the 71 codes a unique, URL-safe slug that leads back to it", () => {
    expect(codes.length).toBe(71);
    expect(new Set(ALL_SLUGS).size).toBe(71);
    for (const c of codes) {
      const s = slugFor(c);
      expect(s, c).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(encodeURIComponent(s)).toBe(s);
      expect(codeForSlug(s), c).toBe(c);
      expect(learnHref(c)).toBe(`/learn/${s}`);
    }
  });
  it("maps the awkward codes as intended", () => {
    expect(slugFor("LAO/LAE")).toBe("lao-lae");
    expect(slugFor("RAO/RAE")).toBe("rao-rae");
    expect(slugFor("PRC(S)")).toBe("prc-s");
    expect(slugFor("ISC_")).toBe("isc");
    expect(slugFor("1AVB")).toBe("1avb");
    expect(codeForSlug("AFIB")).toBe("AFIB");
    expect(codeForSlug("nope")).toBeUndefined();
  });
  it("never collides with the room's fixed routes", () => {
    for (const fixed of ["habits", "playground"]) expect(ALL_SLUGS).not.toContain(fixed);
  });
  it("matches the slug rule the example script used for public/atlas folders", () => {
    for (const c of codes) expect(scriptSlug(c), c).toBe(slugFor(c));
  });
});

describe("atlas snapshots", () => {
  it("cover all 71 statements in every snapshot", () => {
    for (const snap of [PREVALENCE.statements, MODEL_TEST.statements, EXAMPLES.statements]) {
      expect(Object.keys(snap).sort()).toEqual([...codes].sort());
    }
  });
  it("agree with each other: PTB-XL's fold-10 counts equal the bundle's test positives", () => {
    expect(PREVALENCE.records).toBe(21799);
    expect(PREVALENCE.testRecords).toBe(2198);
    for (const c of codes) {
      const p = PREVALENCE.statements[c];
      const m = MODEL_TEST.statements[c];
      expect(p.testRecords, c).toBe(m.positives);
      expect(m.n, c).toBe(PREVALENCE.testRecords);
      expect(p.share, c).toBeCloseTo(p.records / PREVALENCE.records, 10);
      expect(m.tooFew, c).toBe(m.positives < MODEL_TEST.minPositives);
      expect(m.aucCi95[0], c).toBeLessThanOrEqual(m.auc);
      expect(m.aucCi95[1], c).toBeGreaterThanOrEqual(m.auc);
    }
  });
  it("chooses examples by the stated rule: one for each statement with a test positive, up to five for the 25 most common", () => {
    for (const c of codes) {
      const ex = examplesFor(c);
      const p = PREVALENCE.statements[c];
      const want = Math.min(p.testRecords, p.rank <= 25 ? 5 : 1);
      expect(ex.length, c).toBe(want);
      for (const e of ex) expect(e.labels, c).toContain(c);
      const lik = ex.map((e) => e.likelihood);
      expect(lik, c).toEqual([...lik].sort((a, b) => b - a));
    }
  });
  it("has every chosen example on disk as a 10 s, 12-lead ECG for the viewer", () => {
    for (const c of codes) {
      for (const e of examplesFor(c)) {
        const path = join(PUBLIC, e.path);
        expect(existsSync(path), e.path).toBe(true);
        const doc = JSON.parse(readFileSync(path, "utf8"));
        expect(doc.meta.ecg_id).toBe(e.ecg_id);
        expect(doc.ecg.leads).toHaveLength(12);
        expect(doc.ecg.signal.length / doc.ecg.fs).toBe(10);
        expect(doc.ecg.signal[0]).toHaveLength(12);
      }
    }
  }, 30_000);  // reads 171 example files: slow when the PC is busy, not a hang
});

describe("atlas helpers", () => {
  it("reads PTB-XL's CSV and its Python-style label dicts", () => {
    const rows = parseCsv('ecg_id,scp_codes,report\n1,"{\'NORM\': 100.0, \'SR\': 0.0}","a, ""b"""\n');
    expect(rows).toEqual([{ ecg_id: "1", scp_codes: "{'NORM': 100.0, 'SR': 0.0}", report: 'a, "b"' }]);
    expect(parseScpCodes(rows[0].scp_codes)).toEqual({ NORM: 100, SR: 0 });
    expect(parseScpCodes("{'LAO/LAE': 50.0, 'PRC(S)': 0.0}")).toEqual({ "LAO/LAE": 50, "PRC(S)": 0 });
  });
  it("takes the first sentence and says 'fewer than 1 in 100' rather than rounding to 0", () => {
    expect(firstSentence("One. Two.")).toBe("One.");
    expect(firstSentence("No stop")).toBe("No stop");
    expect(per100(0.069)).toBe(7);
    expect(per100(0.004)).toBeNull();
  });
});
