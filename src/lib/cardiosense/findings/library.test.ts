import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FINDINGS, GROUPS } from "./library";
import { SOURCES } from "./sources";

const served = JSON.parse(readFileSync(join(__dirname, "../../../../public/examples/ptbxl00057_norm.json"), "utf8"));
const codes: string[] = served.diagnosis.statements.map((s: { code: string }) => s.code);

describe("findings library", () => {
  it("has exactly one entry for every statement the served models read", () => {
    expect(codes.length).toBe(71);
    expect(FINDINGS.map((f) => f.code).sort()).toEqual([...codes].sort());
    expect(new Set(FINDINGS.map((f) => f.code)).size).toBe(FINDINGS.length);
  });
  it("cites only sources that exist, at least one each", () => {
    for (const f of FINDINGS) {
      expect(f.sources.length, f.code).toBeGreaterThan(0);
      for (const s of f.sources) expect(SOURCES[s], `${f.code}: ${s}`).toBeDefined();
    }
  });
  it("keeps every number of the English text in the Hinglish text", () => {
    for (const f of FINDINGS) {
      const nums = (t: string) => (t.match(/\d+/g) ?? []).sort();
      expect(nums(f.me.hinglish), f.code).toEqual(nums(f.me.en));
    }
  });
  it("never gives a dose or tells someone to start or stop a medicine", () => {
    const banned = /\b(mg|dose|dosage|take (?:a|an|your)|stop taking|start taking)\b/i;
    for (const f of FINDINGS) expect(`${f.me.en} ${f.me.hinglish}`, f.code).not.toMatch(banned);
  });
  it("points to emergency help wherever the care level is urgent", () => {
    for (const f of FINDINGS.filter((x) => x.care === "urgent")) {
      expect(f.me.en, f.code).toMatch(/emergency/i);
      expect(f.me.hinglish, f.code).toMatch(/emergency/i);
    }
  });
  it("puts every finding in a known atlas group, with plain text of a readable length", () => {
    for (const f of FINDINGS) {
      expect(GROUPS[f.group], f.code).toBeDefined();
      expect(f.me.en.length, f.code).toBeLessThan(330);
      expect(f.spot.length, f.code).toBeGreaterThan(20);
    }
  });
});
