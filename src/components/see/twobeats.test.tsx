import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import pvc from "@/lib/see/fixtures/pvc.json";
import example from "../../../public/examples/ptbxl00057_norm.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { buildSee } from "@/lib/see";
import { aboutBeat, beatCut, cuttable, firstBeat } from "@/lib/see/compare";
import { TwoBeats } from "./TwoBeats";

afterEach(cleanup);
const A = (x: unknown) => x as Analysis;

it("cuts one beat exactly as the typical beat's beats are cut, levelled before R, and refuses one at the edge", () => {
  const see = buildSee(A(pvc));
  if (!see.ok) throw new Error("fixture should read");
  const { set, mb, rhythm, stripLead } = see;
  const i = rhythm.beats.findIndex((_, k) => cuttable(set, mb, rhythm, k));
  const cut = beatCut(set, mb, rhythm.beats[i].sample, stripLead)!;
  expect(cut.length).toBe(mb.len);
  const from = mb.pre - Math.round(0.09 * set.fs), to = mb.pre - Math.round(0.07 * set.fs);
  let lvl = 0; for (let k = from; k <= to; k++) lvl += cut[k];
  expect(Math.abs(lvl / (to - from + 1))).toBeLessThan(1e-9);
  expect(beatCut(set, mb, 2, stripLead)).toBeNull();
});

it("shows the early beat first in a recording with one, and says what the rhythm measured about it", () => {
  const see = buildSee(A(pvc));
  if (!see.ok) throw new Error("fixture should read");
  const f = firstBeat(see.set, see.mb, see.rhythm)!;
  expect(f.flagged).toBe(true);
  const b = see.rhythm.beats[f.index];
  expect(b.early || b.shape === "different").toBe(true);
  render(<TwoBeats analysis={A(pvc)} />);
  expect(screen.getByText(/The first one shown is the first that came early or looks different/)).toBeTruthy();
  expect(screen.getByText(aboutBeat(see.rhythm, f.index))).toBeTruthy();
  expect(screen.getByRole("img", { name: new RegExp(`Beat ${f.index + 1} over your typical beat`) })).toBeTruthy();
});

it("starts in the middle when no beat stands out, and lets any whole beat and any read lead be chosen", () => {
  const see = buildSee(A(example));
  if (!see.ok) throw new Error("example should read");
  render(<TwoBeats analysis={A(example)} />);
  expect(screen.getByText(/None of your beats came early or looked different/)).toBeTruthy();
  const beats = within(screen.getByRole("radiogroup", { name: /^Beats, lead/ })).getAllByRole("radio");
  expect(beats).toHaveLength(see.rhythm.beats.length);
  const target = beats.findIndex((b, k) => !(b as HTMLButtonElement).disabled && b.getAttribute("aria-checked") !== "true" && k > 0);
  fireEvent.click(beats[target]);
  expect(screen.getByText(new RegExp(`^Beat ${target + 1} of ${see.rhythm.beats.length}`))).toBeTruthy();
  fireEvent.click(within(screen.getByRole("radiogroup", { name: "Lead" })).getByRole("radio", { name: "V1" }));
  expect(screen.getByRole("img", { name: /lead V1$/ })).toBeTruthy();
});

it("draws nothing for a refused reading", () => {
  const { container } = render(<TwoBeats analysis={A({ ...example, diagnosis: { ...(example as unknown as Analysis).diagnosis, status: "refused" } })} />);
  expect(container.innerHTML).toBe("");
});
