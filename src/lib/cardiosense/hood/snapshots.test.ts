import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import log from "./fixtures/findings-log.json";
import external from "./data/external.json";
import traces from "./data/failure-traces.json";
import failures from "./fixtures/failures-afib.json";
import register from "./data/research-desk.json";
import { IMAGE_DB } from "./datasets";
import { ALL_SLUGS, codeForSlug, slugFor } from "../findings/slug";

/** FINDINGS.md split at its "## <date>: <title>" headings. */
const ENTRIES = log.findings.split(/\n(?=## )/).slice(1).map((p) => {
  const [head, ...body] = p.split("\n"), [date, ...title] = head.slice(3).split(": ");
  return { date, title: title.join(": "), body: body.join("\n") };
});
const PUBLIC = resolve(__dirname, "../../../../public");

describe("research desk snapshot", () => {
  it("carries the register and nothing of the raw log or the paper plan", () => {
    expect(register.experiments.length).toBeGreaterThan(10);
    expect(Object.keys(register)).not.toContain("findings");
    for (const e of register.experiments) for (const k of ["findings_heading", "findings_note", "arm"]) expect(Object.keys(e), e.id).not.toContain(k);
    expect(ENTRIES.length).toBeGreaterThan(20);
  });

  it("ECG-Image-Database numbers come from their findings entry", () => {
    const e = ENTRIES.find((x) => x.title.startsWith(IMAGE_DB.entry))!;
    expect(e.body).toContain(`Of D0's ${IMAGE_DB.d0} records`);
    expect(e.body).toContain(`${IMAGE_DB.d0Test} in fold 10`);
  });
});

describe("external snapshot agrees with the findings log", () => {
  const text = log.findings;
  it("every hospital's macro AUC, as FINDINGS rounds it", () => {
    for (const d of Object.values(external.served)) expect(text).toContain(d.macro_auc_answered.toFixed(3));
    expect(text).toContain(external.code_test.macro_auc.toFixed(3));
    expect(text).toContain(external.ptbxl_fold10.macro_auc.toFixed(3));
  });
  it("heart attack numbers: STEMI 0.85 and NSTEMI 0.62", () => {
    expect(external.chongqing.targets.STEMI.any_infarct.toFixed(2)).toBe("0.85");
    expect(external.chongqing.targets.NSTEMI.any_infarct.toFixed(2)).toBe("0.62");
  });
});

describe("failure gallery coverage", () => {
  it("every finding in the failure file has a gallery page (slug)", () => {
    for (const code of failures.codes) {
      expect(ALL_SLUGS, code).toContain(slugFor(code));
      expect(codeForSlug(slugFor(code))).toBe(code);
    }
    expect(failures.codes).toHaveLength(71);
  });
  it("every trace listed exists on disk, in the viewer's format, for a case of that list", () => {
    let n = 0;
    for (const [code, kinds] of Object.entries(traces.statements as Record<string, Record<string, number[]>>)) {
      for (const [kind, ids] of Object.entries(kinds)) {
        expect(ids.length).toBeLessThanOrEqual((traces.top as Record<string, number>)[kind]);
        for (const id of ids) {
          const f = resolve(PUBLIC, "failures", slugFor(code), `${id}.json`);
          expect(existsSync(f), f).toBe(true);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(200);
    const doc = JSON.parse(readFileSync(resolve(PUBLIC, "failures", "afib", `${traces.statements.AFIB.missed[0]}.json`), "utf8"));
    expect(doc.meta).toMatchObject({ source: "PTB-XL 1.0.3", licence: "CC BY 4.0" });
    expect(doc.ecg.fs).toBe(100);
    expect(doc.ecg.leads).toHaveLength(12);
    expect(doc.ecg.signal).toHaveLength(1000);
  });
  it("traces follow the file's order: the first cases of each list", () => {
    const st = failures.statement as unknown as { cases: Record<string, { ecg_id: number }[]> };
    const want = traces.statements.AFIB as Record<string, number[]>;
    for (const [kind, ids] of Object.entries(want)) expect(ids).toEqual(st.cases[kind].slice(0, ids.length).map((c) => c.ecg_id));
  });
});
