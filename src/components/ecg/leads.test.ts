import { describe, expect, it } from "vitest";
import { canonicalLeadName, resolveLeads, STANDARD_LEADS } from "./leads";

describe("canonicalLeadName", () => {
  it("accepts common spellings", () => {
    const cases: [string, string][] = [
      ["I", "I"],
      ["ii", "II"],
      [" III ", "III"],
      ["Lead II", "II"],
      ["lead_v1", "V1"],
      ["AVR", "aVR"],
      ["avl", "aVL"],
      ["aVF", "aVF"],
      ["DI", "I"],
      ["DII", "II"],
      ["D3", "III"],
      ["v6", "V6"],
      ["V 4", "V4"],
    ];
    for (const [raw, std] of cases) expect(canonicalLeadName(raw)).toBe(std);
  });

  it("never maps inverted or unknown leads", () => {
    for (const raw of ["-aVR", "−aVR", "MLII", "V7", "V4R", "", "X", "lead", "IV"]) expect(canonicalLeadName(raw)).toBeNull();
    expect(canonicalLeadName(undefined)).toBeNull();
    expect(canonicalLeadName(2)).toBeNull();
  });
});

describe("resolveLeads", () => {
  it("orders standard leads clinically whatever the record order", () => {
    const r = resolveLeads(["V6", "aVF", "I", "ii", "V1"]);
    expect(r.ordered.map((l) => l.label)).toEqual(["I", "II", "aVF", "V1", "V6"]);
    expect(r.byStandard.get("II")?.index).toBe(3);
    expect(r.absent).toEqual(["III", "aVR", "aVL", "V2", "V3", "V4", "V5"]);
  });

  it("keeps extra leads after the standard ones and drops duplicates", () => {
    const r = resolveLeads(["MLII", "II", "V5", "lead II", "MLII", "", "V4R"]);
    expect(r.ordered.map((l) => l.label)).toEqual(["II", "V5", "MLII", "Lead 6", "V4R"]);
    expect(r.duplicates).toEqual(["lead II", "MLII"]);
    expect(r.ordered.find((l) => l.label === "V4R")?.canonical).toBeNull();
  });

  it("a full standard record has nothing absent", () => {
    const r = resolveLeads([...STANDARD_LEADS]);
    expect(r.absent).toEqual([]);
    expect(r.ordered.map((l) => l.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
});
