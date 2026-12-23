import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import council from "@/lib/cardiosense/council/crbbb.fixture.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { leadIn, partOf, walkSteps, windowOf } from "@/lib/cardiosense/walk";
import { WhyWalk } from "./WhyWalk";

afterEach(cleanup);
const A = { ...(crbbb as unknown as Analysis), council } as unknown as Analysis;

it("reads the lead and the part from a measurement's name", () => {
  expect([leadIn("qrs_net_V1_mv"), leadIn("r_V2_mv"), leadIn("t_min_aVR_mv"), leadIn("qrs_ms"), leadIn("pr_ms")]).toEqual(["V1", "V2", "aVR", null, null]);
  expect([partOf("qrs_net_V1_mv"), partOf("rs_ratio_V1"), partOf("st_slope_V1_mv"), partOf("t_min_aVR_mv"), partOf("pr_ms")]).toEqual(["qrs", "qrs", "st", "t", "pr"]);
  expect(windowOf("pr", { pOn: null, qrsOn: -40, qrsOff: 60, tOff: 380 })).toBeNull();
});

it("builds steps only from what was measured, and none for a finding without reasons", () => {
  const steps = walkSteps("CRBBB", A);
  expect(steps.length).toBeGreaterThan(1);
  expect(steps[0]).toMatchObject({ lead: "V1", part: "qrs" });
  expect(steps.some((s) => s.title.startsWith("The textbook rule is met"))).toBe(true);
  expect(walkSteps("AFIB", { council: null, criteria: null })).toEqual([]);
});

it("walks step by step, drawing the lead and shading the part", () => {
  render(<WhyWalk code="CRBBB" name="Complete right bundle branch block" analysis={A} />);
  fireEvent.click(screen.getByRole("button", { name: "Show me where" }));
  expect(screen.getByText(/^Step 1 of \d, lead V1$/)).toBeTruthy();
  expect(screen.getByRole("img", { name: /lead V1, the QRS shaded/ })).toBeTruthy();
  const n = walkSteps("CRBBB", A).length;
  for (let k = 0; k < n; k++) fireEvent.click(screen.getByRole("button", { name: k === n - 1 ? "Finish" : "Next" }));
  expect(screen.getByText("That is what the reading saw")).toBeTruthy();
});

// found on the PVC demo: a reason the second reader could not measure has value null, and crashed the whole reading page
it("explains a reason that could not be measured instead of breaking", () => {
  const f = (council as unknown as { findings: { code: string; classical: { reasons: unknown[] } }[] }).findings.find((x) => x.code === "CRBBB")!;
  const missing = { measurement: "pr_ms", words: "PR interval", value: null, unit: "ms", usual: null, effect: "lowered", contribution: -0.3, text: "PR interval: could not be measured, which lowered it" };
  const withMissing = { ...council, findings: [{ ...f, classical: { ...f.classical, reasons: [missing, ...f.classical.reasons] } }] };
  const steps = walkSteps("CRBBB", { ...A, council: withMissing } as unknown as Analysis);
  expect(steps[0]).toMatchObject({ part: "pr", title: "PR interval: could not be measured" });
  expect(steps[0].text).toMatch(/moved the second reader against the finding/);
  expect(steps[0].usual).toBeUndefined();
  render(<WhyWalk code="CRBBB" name="Complete right bundle branch block" analysis={{ ...A, council: withMissing } as unknown as Analysis} />);
  fireEvent.click(screen.getByRole("button", { name: "Show me where" }));
  // the title runs through tap-to-explain, which makes "PR" a term button: read the whole line
  expect(document.querySelector(".ww-say .title-sub")?.textContent).toBe("PR interval: could not be measured");
});
