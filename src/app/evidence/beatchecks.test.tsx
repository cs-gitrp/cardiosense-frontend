import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import card from "./beats.fixture.json";
import { BeatChecks } from "./BeatChecks";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const t = card.beats.test;

it("reads every number from the card and puts the weak one in the words", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(card))));
  render(<BeatChecks />);
  expect(await screen.findByRole("heading", { name: "Extra beats on one lead" })).toBeTruthy();
  const V = Math.round(t.incart_lead_I.classes.V.se * 100), S = Math.round(t.incart_lead_I.classes.S.se * 100);
  expect(document.body.textContent).toContain(`it found ${V} in 100 extra beats from the lower chambers but only ${S} in 100 from the upper chambers`);
  expect(document.body.textContent).toContain(`on MIT-BIH it found ${Math.round(t.mitbih_ds2_mlii.classes.S.se * 100)} in 100`);
  expect(screen.getAllByRole("row")).toHaveLength(1 + 3);       // only the tests the card has
  const missed = Object.values(t.mitbih_ds2_mlii_our_detector.missed_by_detector!).reduce((s, v) => s + v, 0);
  expect(document.body.textContent).toContain(`the detector missed ${missed.toLocaleString("en-US")} beats`);
  for (const l of card.beats.limitations) expect(screen.getByText(l)).toBeTruthy();
});

it("shows nothing when the server has no beat classifier", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  const { container } = render(<BeatChecks />);
  await new Promise((r) => setTimeout(r, 20));
  expect(container.textContent).toBe("");
});
