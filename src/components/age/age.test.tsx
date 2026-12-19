import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Analysis } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lens } from "@/lib/prefs/prefs";
import { HeartAge } from "./HeartAge";
import { HeartAgeEvidence } from "./HeartAgeEvidence";
import { bandOf, heartAgeData, heartAgeOf, inTen, placeOf, usableAge } from "./age-data";
import examples from "./examples.json";

afterEach(cleanup);
const reading = (age: number | string | null = null, heart_age: unknown = examples["ptbxl00172_crbbb"]) =>
  ({ patient: { age, sex: null }, heart_age }) as unknown as Analysis;
const show = (lens: Lens, a: Analysis) =>
  render(<PrefsProvider initial={{ lens, lang: "en", theme: "light" }}><HeartAge analysis={a} /></PrefsProvider>);

describe("heart age", () => {
  it("says nothing for a reading without it", () => {
    for (const h of [null, "", {}, { interval_90: [40, null], estimate_years: 50 }]) {
      const { container } = show("clinician", reading(40, h));
      expect(container.textContent).toBe("");
      cleanup();
    }
  });

  it("is off in the Me lens until asked for, then shows the range and can be hidden again", () => {
    show("me", reading());
    expect(screen.queryByTestId("heart-age-range")).toBeNull();
    const b = screen.getByRole("button", { name: "Show my heart age" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(b);
    expect(screen.getByTestId("heart-age-range").textContent).toBe("This ECG looks typical for ages 51 to 84");
    expect(screen.queryByText(/Middle estimate/)).toBeNull(); // the single number never leads in Me
    fireEvent.click(screen.getByRole("button", { name: "Hide heart age" }));
    expect(screen.queryByTestId("heart-age-range")).toBeNull();
  });

  it("shows the estimate and its error to learners, and the test table to clinicians only", () => {
    show("learner", reading());
    expect(screen.getByText(/Middle estimate 71\. In testing it was 6\.9 years off/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    cleanup();
    show("clinician", reading());
    expect(screen.getByRole("table").textContent).toContain("90.1%");
  });

  it("compares with the age in the file, calmly, and says how usual it is to fall outside", () => {
    show("learner", reading(40));
    const c = screen.getByTestId("heart-age-compare").textContent!;
    expect(c).toContain("looks like those of older people");
    expect(c).toContain("about 10 in 100");
    expect(c).toContain("16 in 100 at other hospitals");
    expect(c).toContain("not a diagnosis");
    expect(screen.queryByLabelText(/Age when this was recorded/)).toBeNull();
  });

  it("takes a typed age, refuses children, and explains the lean at 75 and over", () => {
    show("learner", reading());
    const input = screen.getByLabelText(/Age when this was recorded/);
    fireEvent.change(input, { target: { value: "12" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByTestId("heart-age-compare")).toBeNull();
    fireEvent.change(input, { target: { value: "80" } });
    expect(screen.getByTestId("heart-age-compare").textContent).toMatch(/80 is inside the range.*75 and over usually read about 6 years too young/);
  });

  it("reads ages as files write them", () => {
    expect(usableAge("67")).toBe(67);
    expect([null, "", "x", 300, 16, NaN].map(usableAge)).toEqual([null, null, null, null, null, null]);
    expect([placeOf([51, 84], 50), placeOf([51, 84], 51), placeOf([51, 84], 84), placeOf([51, 84], 85)]).toEqual(["above", "inside", "inside", "below"]);
    expect([17, 29, 30, 74, 75, 110].map((a) => bandOf(a).name)).toEqual(["16-29", "16-29", "30-44", "60-74", "75+", "75+"]);
    expect([0.9012, 0.838, 0.8999].map(inTen)).toEqual(["9 in 10", "8 in 10", "8 in 10"]);
  });

  it("uses the same numbers as the API's answer", () => {
    const h = heartAgeOf(reading())!;
    const ext = Object.values(heartAgeData.external).map((e) => e.overall.coverage);
    expect(h.coverage_test).toBe(heartAgeData.test.overall.coverage);
    expect(h.coverage_external).toEqual([Math.min(...ext), Math.max(...ext)]);
    const old = examples["ptbxl00172_crbbb, age 80 in the file"].for_your_age!;
    expect(old.usual_gap_years).toBe(bandOf(80).row.gap.median);
  });

  it("admits on the evidence page where it falls short", () => {
    const text = render(<HeartAgeEvidence />).container.textContent!;
    for (const part of ["90.1%", "83.8% to 86.5%", "84.8%", "6 years too young", "28 years on average"]) expect(text).toContain(part);
  });
});
