import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import check from "@/lib/see/atria-check.json";
import { SignalChecks } from "./SignalChecks";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("every beat, and the signal before it", () => {
  it("prints the check's own counts, and the ones kept back beside them", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    render(<SignalChecks />);
    const { isp, ispTest } = check, text = document.body.textContent!, pct = (v: number) => `${(v * 100).toFixed(1)}%`;
    for (const s of [`${isp.beats.found.toLocaleString("en-US")} of ${isp.beats.marked.toLocaleString("en-US")}`, pct(isp.sensitivity), pct(isp.precision), `${isp.withoutP.refused} of ${isp.withoutP.records}`, pct(ispTest.sensitivity), pct(ispTest.precision)]) expect(text).toContain(s);
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/P waves by distance from the cardiologists’ mark/);
  });
  it("the dots are the P waves it found: all but the few off the sheet, most within one square of the mark", () => {
    const n = check.isp.spread.reduce((s, v) => s + v, 0), near = check.isp.spread.slice(8, 24).reduce((s, v) => s + v, 0);
    expect(check.isp.spread).toHaveLength(32); expect(check.isp.found - n).toBeGreaterThanOrEqual(0); expect(check.isp.found - n).toBeLessThan(30);
    expect(near / check.isp.found).toBeGreaterThan(0.95);
  });
});
