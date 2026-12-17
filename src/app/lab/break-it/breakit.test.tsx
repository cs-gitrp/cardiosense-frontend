import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import caution from "@/lib/cardiosense/fixtures/caution.json";
import samples from "@/lib/cardiosense/fixtures/samples.json";
import type { Analysis } from "@/lib/cardiosense/types";
import BreakIt, { changedCalls, damageOf } from "./BreakIt";

const perturb = vi.fn();
vi.mock("@/lib/cardiosense/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/client")>()),
  getSamples: () => Promise.resolve(samples),
  perturbDemo: (...a: unknown[]) => perturb(...a),
}));

const zero = { white_noise_mV: 0, mains_50hz_mV: 0, emg_burst_mV: 0, wander_mV: 0 };
beforeEach(() => { perturb.mockReset(); perturb.mockImplementation((_s: string, d: object) => Promise.resolve(Object.keys(d).length ? caution : norm)); });
afterEach(cleanup);

describe("break it yourself", () => {
  it("sends only the damage that is set", () => {
    expect(damageOf(zero, {}, "none")).toEqual({});
    expect(damageOf({ ...zero, wander_mV: 2 }, { V1: "flat", V2: "missing", I: "on" }, "LA-RA"))
      .toEqual({ wander_mV: 2, leads_off: ["V1"], leads_missing: ["V2"], swap: "LA-RA" });
  });

  it("lists findings whose call changed, likely first", () => {
    const a = JSON.parse(JSON.stringify(norm)) as Analysis;
    const b = JSON.parse(JSON.stringify(norm)) as Analysis;
    b.diagnosis.statements[0].call = "can't tell";
    const c = changedCalls(a, b);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ code: a.diagnosis.statements[0].code, from: a.diagnosis.statements[0].call, to: "can't tell" });
    expect(changedCalls(a, a)).toEqual([]);
  });

  it("reads the clean ECG first, then the damaged one a moment after the slider stops", async () => {
    render(<BreakIt />);
    await waitFor(() => expect(perturb).toHaveBeenCalledWith("ptbxl00057_norm", {}));
    fireEvent.change(screen.getByLabelText(/Baseline wander/), { target: { value: "2" } });
    await waitFor(() => expect(perturb).toHaveBeenCalledWith("ptbxl00057_norm", { wander_mV: 2 }, 0, expect.anything()), { timeout: 2500 });
    expect(await screen.findByText(/Changed from the undamaged ECG/)).toBeTruthy();
  });

  it("cycles a lead through recorded, flat and not recorded", () => {
    render(<BreakIt />);
    const v1 = screen.getByRole("button", { name: "V1: on" });
    fireEvent.click(v1);
    expect(screen.getByRole("button", { name: "V1: flat" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "V1: flat" }));
    expect(screen.getByRole("button", { name: "V1: missing" })).toBeTruthy();
  });
});
