import { describe, expect, it } from "vitest";
import cases from "./redflags.cases.json";
import { redFlag } from "./redflags";

describe("emergency symptoms in free text", () => {
  it("gives the backend guide's verdict for every phrase", () => {
    expect(cases.length).toBeGreaterThan(250);
    expect(cases.filter(([, kind]) => kind).length).toBeGreaterThan(50);
    const wrong = cases.filter(([text, kind]) => redFlag(text) !== kind).map(([text, kind]) => ({ text, kind, got: redFlag(text as string) }));
    expect(wrong).toEqual([]);
  });

  it("handles no text", () => {
    expect(redFlag(null)).toBeNull();
    expect(redFlag(undefined)).toBeNull();
    expect(redFlag("")).toBeNull();
  });
});
