import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import research from "./data/research.json";
import external from "./data/external.json";
import traces from "./data/failure-traces.json";
import failures from "./fixtures/failures-afib.json";
import { CARDS, ENTRIES, PROTOCOL, entryFor, parseFindings } from "./research";
import { IMAGE_DB } from "./datasets";
import { ALL_SLUGS, codeForSlug, slugFor } from "../findings/slug";

const PUBLIC = resolve(__dirname, "../../../../public");

describe("research desk snapshot", () => {
  it("has every FINDINGS entry, newest first, and the protocol", () => {
    const headings = (research.findings.match(/^## /gm) ?? []).length;
    expect(ENTRIES.length).toBe(headings);
    expect(ENTRIES.length).toBeGreaterThan(20);
    // newest first: the first dated entry is at least as recent as every other (not a fixed date: the log grows)
    const when = (d: string) => Date.parse(`${d} UTC`);
    const dated = ENTRIES.filter((e) => !Number.isNaN(when(e.date)));
    expect(dated.length).toBeGreaterThan(20);
    for (const e of dated) expect(when(dated[0].date)).toBeGreaterThanOrEqual(when(e.date));
    expect(PROTOCOL).toMatch(/^# Paper 1 pilot/);
  });
  it("parses headings into date and title", () => {
    expect(parseFindings("# Log\n\nintro\n\n## 1 Jan 2027: A thing: with colon\n\nbody text\n## 2 Jan 2027: B\nb")).toEqual([
      { date: "1 Jan 2027", title: "A thing: with colon", body: "body text" },
      { date: "2 Jan 2027", title: "B", body: "b" },
    ]);
  });
  it.each(CARDS)("card $id: its entry exists and every number in its result is written there", (c) => {
    const e = entryFor(c);
    expect(e, c.entry).toBeDefined();
    for (const [k, v] of Object.entries(c.slots)) expect(e!.body, `${c.id}.${k}`).toContain(v);
    expect(`${e!.date} ${e!.body} ${c.protocol ? PROTOCOL : ""}`).toContain(c.ruleDate.split(" ")[0]);
  });
  it("shows failed and negative results too", () => {
    expect(CARDS.map((c) => c.status)).toEqual(expect.arrayContaining(["negative", "notAdopted", "running"]));
  });
  it("ECG-Image-Database numbers come from their findings entry", () => {
    const e = ENTRIES.find((x) => x.title.startsWith(IMAGE_DB.entry))!;
    expect(e.body).toContain(`Of D0's ${IMAGE_DB.d0} records`);
    expect(e.body).toContain(`${IMAGE_DB.d0Test} in fold 10`);
  });
});

describe("external snapshot agrees with the findings log", () => {
  const log = research.findings;
  it("every hospital's macro AUC, as FINDINGS rounds it", () => {
    for (const d of Object.values(external.served)) expect(log).toContain(d.macro_auc_answered.toFixed(3));
    expect(log).toContain(external.code_test.macro_auc.toFixed(3));
    expect(log).toContain(external.ptbxl_fold10.macro_auc.toFixed(3));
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
