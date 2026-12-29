import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TwinChecks } from "./TwinChecks";

const c = (k: number, n: number, needs: number, passes: boolean, most = false) => ({ k, n, share: k / n, ci95: [k / n - 0.02, k / n + 0.02], ...(most ? { needs_at_most: needs } : { needs }), passes });
const card = { library: { n: 3316 }, validation: { people: 1181,
  V1_available: c(1181, 1192, 0.9, true), V2_twin_reads_normal: c(819, 1181, 0.95, false), V3_rate_and_axis: c(1147, 1181, 0.9, true),
  V5_false_highlights: c(27, 572, 0.075, true, true),
  V4_segment: { BBB: c(86, 105, 0.8, true), "1AVB": c(32, 63, 0.8, false), LVH: c(75, 213, 0.6, false), STTC: c(92, 346, 0.6, false) } } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("lists every check with its result, failures included, and says why nothing is marked", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(card))));
  render(<TwinChecks />);
  expect(await screen.findByRole("heading", { name: /no mark we can’t prove/ })).toBeTruthy();
  expect(screen.getByText(/4 of 8 checks met their bar/)).toBeTruthy();
  expect(screen.getAllByText("failed")).toHaveLength(4);
  expect(screen.getByText(/27 in 100/)).toBeTruthy();
  expect(screen.getByText(/About 3 in 10 of the normal ECGs/)).toBeTruthy();
  expect(screen.getByText(/marks nothing/)).toBeTruthy();
});

it("shows nothing when the server has no twin library", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  const { container } = render(<TwinChecks />);
  await new Promise((r) => setTimeout(r, 20));
  expect(container.textContent).toBe("");
});
