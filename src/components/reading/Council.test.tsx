import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import crbbb from "@/lib/cardiosense/council/crbbb.fixture.json";
import analysis from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import type { Council as CouncilData, CouncilFinding } from "@/lib/cardiosense/council/types";
import type { Analysis, Statement } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lens } from "@/lib/prefs/prefs";
import { Council, ruler, seats } from "./Council";

afterEach(cleanup);
const C = crbbb as unknown as CouncilData, A = analysis as unknown as Analysis, ST = A.diagnosis.statements;
const ui = (council: CouncilData | null | undefined, lens: Lens = "me", statements: Statement[] = ST) =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang: "en" }}><Council council={council} statements={statements} criteria={A.criteria} /></PrefsProvider>);
const one = C.findings.find((f) => f.code === "CRBBB")!;
const withOne = (p: Partial<CouncilFinding>, disagree = false): CouncilData => ({ ...C, findings: [{ ...one, ...p }], summary: { ...C.summary, agree_present: disagree ? [] : ["CRBBB"], disagree: disagree ? ["CRBBB"] : [] } });

it("Me: all three votes, one reason, and what agreement was worth in testing", () => {
  const { container } = ui(C);
  expect(screen.getByText("All three agree")).toBeTruthy();
  expect(container.textContent).toContain("was right 86 times in 100");
  expect(screen.getAllByText(/^Normal ECGs here/)).toHaveLength(1);
  expect(container.textContent).toContain("not independent proof");
  expect(container.textContent).not.toContain("95% CI");
});
it("Clinician: three reasons, intervals and every vote on request", () => {
  const { container } = ui(C, "clinician");
  expect(screen.getAllByText(/^Normal ECGs here/)).toHaveLength(3);
  expect(container.textContent).toContain("95% CI 73 to 97, 42 calls, this finding only");
  fireEvent.click(screen.getByRole("button", { name: /Every vote/ }));
  expect(screen.getAllByRole("row")).toHaveLength(C.findings.filter((f) => f.agreement).length + 1);
});
it("a disagreement leads, in plain words", () => {
  ui(withOne({ agreement: "disagree", votes: { yes: 1, no: 2, none: 0 }, classical: { ...one.classical, call: "unlikely" }, rules: { ...one.rules, call: "unlikely" } }, true));
  expect(screen.getByRole("heading", { name: /don’t all agree/ })).toBeTruthy();
  expect(screen.getByText("The readers disagree")).toBeTruthy();
});
it("a possible finding stays possible even when everyone agrees", () => {
  const possible = ST.map((s) => (s.code === "CRBBB" ? { ...s, call: "likely", in_testing: { word: "possible", right: 1, calls: 19, share: 0.05, ci95: null } } : s)) as unknown as Statement[];
  ui(C, "me", possible);
  expect(screen.getByText(/still stays “possible”/)).toBeTruthy();
  expect(screen.queryByText("All three agree")).toBeNull();
});
it("without a council the textbook comparison stays, with the reason said quietly", () => {
  ui({ ...C, available: false, reason: "the recording is shorter than 10 seconds.", findings: [] });
  expect(screen.getByRole("region", { name: "Two readers, side by side" })).toBeTruthy();
  expect(screen.getByText(/did not sit: the recording is shorter/)).toBeTruthy();
  cleanup();
  ui(undefined);
  expect(screen.queryByText(/did not sit/)).toBeNull();
});
it("seats and rulers follow the data", () => {
  expect(seats(one).map((s) => s.vote)).toEqual(["yes", "yes", "yes"]);
  const r = ruler({ value: 0.33, usual: [-0.4, -0.06] })!;
  expect(r.from).toBeLessThan(r.to); expect(r.at).toBeGreaterThan(r.to); expect(r.at).toBeLessThan(100);
  expect(ruler({ value: 0, usual: [0, 0] })!.at).toBe(50);
  expect(ruler({ value: 1, usual: null })).toBeNull();
});

it("a reason that could not be measured says so and gets no ruler (found on the PVC demo)", async () => {
  const { ruler } = await import("./Council");
  expect(ruler({ value: null, usual: [100, 200] })).toBeNull();
  expect(ruler({ value: 150, usual: [100, 200] })).not.toBeNull();
});
