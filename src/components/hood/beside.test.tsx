import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import states from "@/components/twin/fixtures/states.json";
import type { Twin } from "@/components/twin/types";
import type { MapPlacement } from "@/lib/cardiosense/hood/map";
import { Beside, SAME_QUESTION, whoOf } from "./Beside";
import { NeighbourList } from "./MapParts";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const you = (states.crbbb.twin as unknown as Twin).beat!;
const NB = {
  ecg_id: 16126, age: 71, sex: "f", beats_averaged: 9, leads: you.leads, unusable: [], wave_mv: you.twin,
  labels: { dominant: { code: "CRBBB", name: "Complete right bundle branch block" }, superclass: "CD",
    statements: [{ code: "CRBBB", name: "Complete right bundle branch block" }, { code: "SR", name: "Sinus rhythm" }],
    about: "What cardiologists wrote on this recording, from PTB-XL. It is not our model's reading of it." },
  note: "This is a different person's recording. It was not matched to you and nothing here is compared: a difference between two people is not a finding.",
  source: "PTB-XL 1.0.3", licence: "CC BY 4.0",
};

it("opens a neighbour as two plain beats, with the cardiologists' labels and the note, and marks nothing", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => NB })));
  render(<Beside id={16126} you={you} onClose={() => {}} />);
  await screen.findByText(NB.note);
  expect(screen.getByRole("heading", { name: /ECG 16126: a 71-year-old woman/ })).toBeTruthy();
  expect(screen.getAllByTestId("twin-trace")).toHaveLength(2);
  expect(document.querySelectorAll(".bs [data-mark], .bs .mark")).toHaveLength(0);
  expect(screen.getByText("What its cardiologists wrote")).toBeTruthy();
  expect(screen.getByText(/not our model's reading/)).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "V1" }));
  expect(screen.getAllByText("lead V1")).toHaveLength(2);
});

it("says plainly when the beat can't be opened", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
  render(<Beside id={5} you={you} onClose={() => {}} />);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/no average beat/));
  expect(whoOf({ age: null, sex: null })).toBe("A person of unknown age");
});

it("offers only the neighbours the API marked can_open, and only on a reading", () => {
  const nb = (id: number, can_open?: boolean) => ({ ecg_id: id, fold: 1, distance: 1, dominant: "SR", superclass: "NORM", labels: ["SR"], can_open });
  const placement = { version: 1, k: 15, glow: 3, position: [0, 0, 0], neighbours: [nb(1, true), nb(2, false), nb(3)],
    familiarity: { score: 0, percentile: 50, unfamiliar: false, unfamiliar_above_percentile: 95 } } as MapPlacement;
  const onOpen = vi.fn();
  const { unmount } = render(<NeighbourList placement={placement} count={3} theme="light" onOpen={onOpen} />);
  const open = screen.getAllByRole("button", { name: /Beside yours/ });
  expect(open).toHaveLength(1);
  fireEvent.click(open[0]); expect(onOpen).toHaveBeenCalledWith(1);
  unmount();
  render(<NeighbourList placement={placement} count={3} theme="light" />);
  expect(screen.queryByRole("button", { name: /Beside yours/ })).toBeNull();
});

it("asks CardioBot the suggested question, and won't pair beats stored in different frames", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ...NB, fs: 250, t0_index: 100 }) })));
  const onAsk = vi.fn();
  render(<Beside id={16126} you={you} onClose={() => {}} onAsk={onAsk} />);
  fireEvent.click(await screen.findByRole("button", { name: SAME_QUESTION }));
  expect(onAsk).toHaveBeenCalledWith(SAME_QUESTION);
  cleanup();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ...NB, fs: 100, t0_index: 40 }) })));
  render(<Beside id={16126} you={you} onClose={() => {}} />);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/different frame/));
  expect(screen.queryAllByTestId("twin-trace")).toHaveLength(0);
});
