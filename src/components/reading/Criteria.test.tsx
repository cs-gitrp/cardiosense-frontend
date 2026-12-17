import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lens } from "@/lib/prefs/prefs";
import { CriteriaNote, TwoReaders, WITH_CARE, formatValue } from "./Criteria";
import { ReadingView } from "./ReadingView";

afterEach(cleanup);
const A = crbbb as unknown as Analysis;
const inLens = (lens: Lens, ui: React.ReactElement) => render(<PrefsProvider initial={{ theme: "light", lens, lang: "en" }}>{ui}</PrefsProvider>);

describe("textbook criteria", () => {
  it("formats measured values for people", () => {
    const yn: [string, string] = ["yes", "no"];
    expect(formatValue("qrs_ms", 132.651, yn)).toBe("QRS 133 ms");
    expect(formatValue("rsr_prime_V1", false, yn)).toBe("rsr prime V1: no");
    expect(formatValue("st_V2_mv", 0.1234, yn)).toBe("ST V2 0.12 mV");
    expect(formatValue("pattern_V1", "R", yn)).toBe("pattern V1: R");
  });

  it("Me: one plain line saying the textbook agrees, no rule internals", () => {
    inLens("me", <CriteriaNote code="CRBBB" criteria={A.criteria} />);
    expect(screen.getByText(/The textbook check agrees/)).toBeTruthy();
    expect(screen.queryByText(/QRS 133 ms/)).toBeNull();
  });

  it("Clinician: the rule, every measured value and its guideline source", () => {
    inLens("clinician", <CriteriaNote code="CRBBB" criteria={A.criteria} />);
    expect(screen.getByText("Complete right bundle branch block")).toBeTruthy();
    expect(screen.getByText(/QRS 133 ms/)).toBeTruthy();
    expect(screen.getByText(/AHA\/ACCF\/HRS 2009, Part III/)).toBeTruthy();
  });

  it("marks weak rules to be read with care when they fire", () => {
    expect(WITH_CARE.test("long_qtc")).toBe(true);
    expect(WITH_CARE.test("st_elevation_anterior")).toBe(true);
    expect(WITH_CARE.test("complete_rbbb")).toBe(false);
    inLens("learner", <CriteriaNote code="LNGQT" criteria={A.criteria} />);
    expect(screen.getByText(/matched PTB-XL's cardiologists poorly/)).toBeTruthy();
  });

  it("lists where the readers disagree, by finding name", () => {
    inLens("learner", <TwoReaders criteria={A.criteria} statements={A.diagnosis.statements} />);
    const panel = screen.getByRole("region", { name: "Two readers, side by side" });
    expect(within(panel).getByText(/textbook criteria are met, the model doesn't call it/i)).toBeTruthy();
    expect(within(panel).getByText("Long QT-interval")).toBeTruthy();
    expect(within(panel).getByText(/secondary changes/)).toBeTruthy();  // the block explains the ST disagreements
  });

  it("shows nothing for readings saved before criteria existed", () => {
    const { container } = inLens("clinician", <TwoReaders criteria={undefined} statements={[]} />);
    expect(container.textContent).toBe("");
    inLens("me", <ReadingView analysis={norm as unknown as Analysis} title="Normal ECG" />);
    expect(screen.queryByText("Two readers, side by side")).toBeNull();
  });
});
