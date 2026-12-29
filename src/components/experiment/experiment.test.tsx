import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryBackend } from "@/lib/keep/backend";
import { KeepStore } from "@/lib/keep/store";
import type { Experiment } from "@/lib/keep/types";
import R from "@/lib/watch/fixtures/watch-response.json";
import type { WatchResponse, WatchStrip } from "@/lib/watch/types";

const nav = { push: vi.fn(), replace: vi.fn() };
let search = "";
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/my-heart/experiments", useSearchParams: () => new URLSearchParams(search) }));
let store: KeepStore;
const heard = new Set<() => void>();
vi.mock("@/lib/keep/client", () => ({
  getKeepStore: async () => store, announceKeepChange: () => heard.forEach((f) => f()), onKeepChange: (f: () => void) => { heard.add(f); return () => heard.delete(f); },
}));

import Bench from "@/app/my-heart/experiments/[id]/Bench";
import Experiments from "@/app/my-heart/experiments/Experiments";
import { Checked } from "./Checked";
import { Played } from "./Played";

const one = (R as unknown as WatchResponse).strips[0];
const strip = (file: string, recorded: string, bpm: number): WatchStrip => ({ ...one, file, recorded, rate: { average_bpm: bpm, min_bpm: bpm, max_bpm: bpm }, noise: { segments: [], noisy_seconds: 0, verdict: "clean" } });
const day = (n: number, t: string) => `2026-12-${n}T${t}:00+05:30`;
/** Before and after coffee on `n` days, and an experiment about it. */
async function seed(n: number, laid = 0, over: Partial<Pick<Experiment, "each" | "design">> = {}) {
  const e = await store.startExperiment({ profileId: "self", measure: "hr", sides: ["after coffee", "before it"], each: 5, design: "pairs", ...over });
  const { ids } = await store.saveStrips("self", Array.from({ length: n }).flatMap((_, i) => [strip(`b${i}`, day(11 + i, "08:00"), 60 + 3 * i), strip(`a${i}`, day(11 + i, "09:00"), 68 + 3 * i + (i % 2))]), null);
  for (let i = 0; i < laid; i++) { await store.layCard(e.id, `s:${ids[2 * i]}`, 1); await store.layCard(e.id, `s:${ids[2 * i + 1]}`, 0); }
  return { e, ids };
}
const button = (name: RegExp | string) => screen.getByRole("button", { name });

beforeEach(async () => {
  let n = 0;
  store = new KeepStore(memoryBackend(), () => new Date("2026-12-10T08:00:00Z"), () => `x${++n}`);
  await store.profiles();
  search = ""; nav.push.mockReset(); heard.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("the bench", () => {
  it("deals one card at a time, face down: the number is nowhere on the page", async () => {
    const { e } = await seed(2);
    render(<Bench id={e.id} />);
    expect(await screen.findByText("4 to sort")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Is your heart rate different after coffee than before it?");
    expect(document.body.textContent).not.toMatch(/\b(60|63|68|72)\b/);
    fireEvent.click(button("before it"));
    expect(await screen.findByText("3 to sort")).toBeTruthy();
    // the same day's other reading can only go to the other side
    expect(button("before it")).toHaveProperty("disabled", true);
    expect(screen.getByText("“before it” already has one from this day.")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("group", { name: /face down/ }), { key: "ArrowLeft" });
    expect(await screen.findByText("2 to sort")).toBeTruthy();
    expect(screen.getByText(/1 of 5 days are complete/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\b(60|68)\b/);
  });

  it("picks a laid card up again, leaves one out and brings it back", async () => {
    const { e } = await seed(1, 1);
    render(<Bench id={e.id} />);
    fireEvent.click(await screen.findByRole("button", { name: /11 Dec 2026, 09:00, laid on “after coffee”/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave it out" }));
    expect(await screen.findByText("Left out (1)")).toBeTruthy();
    expect(screen.getByText("Nothing left to sort.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Bring back 11 Dec 2026/ }));
    expect(await screen.findByText("1 to sort")).toBeTruthy();
  });

  it("turns them over only when all are in, then says what it found, how sure, and what else it could be", async () => {
    const { e } = await seed(5, 5);
    render(<Bench id={e.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn them over" }));
    // nothing gives the answer away while they turn
    await waitFor(async () => expect((await store.experiments())[0].openedAt).toBeTruthy());
    expect(screen.queryByText("What else could have made it")).toBeNull();
    expect(await screen.findByRole("heading", { name: "Your heart beats faster after coffee than before it." }, { timeout: 4500 })).toBeTruthy();
    expect(screen.getByText("By 8 beats a minute, on average.")).toBeTruthy();
    expect(screen.getByText(/With 95% confidence, the true difference is between 8 and 9\./)).toBeTruthy();
    expect(screen.getByText(/The reading after coffee always came second/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /beats a minute, 1\d Dec 2026/ })).toHaveLength(10);
    expect(within(screen.getByRole("region", { name: "Every reading in this experiment" })).getAllByRole("row")).toHaveLength(6);
  });

  it("changing the sorting afterwards asks first, and the answer says so from then on", async () => {
    const { e } = await seed(5, 5);
    await store.openExperiment(e.id);
    render(<Bench id={e.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Change the sorting" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn them back and sort" }));
    expect(await screen.findByRole("button", { name: "Turn them over" })).toBeTruthy();
    await act(async () => { await store.openExperiment(e.id); heard.forEach((f) => f()); });
    expect(await screen.findByText(/The sorting was changed after the numbers had been seen/)).toBeTruthy();
  });

  it("says when readings behind an answer have been deleted, instead of answering without them", async () => {
    const { e, ids } = await seed(5, 5);
    await store.openExperiment(e.id);
    await store.deleteStrip(ids[0]);
    render(<Bench id={e.id} />);
    expect(await screen.findByText("This answer needs a reading that is no longer in My heart.")).toBeTruthy();
    expect(screen.queryByText(/beats faster/)).toBeNull();
  });

  it("deletes with a way back, and knows when it isn't here", async () => {
    const { e } = await seed(1);
    const { unmount } = render(<Bench id={e.id} />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete this experiment" }));
    fireEvent.click(await screen.findByRole("button", { name: "Put it back" }));
    expect(await screen.findByText("2 to sort")).toBeTruthy();
    expect(await store.strips()).toHaveLength(2);
    unmount();
    render(<Bench id="nope" />);
    expect(await screen.findByText("That experiment isn’t on this device.")).toBeTruthy();
  });
});

describe("asking", () => {
  const blanks = () => screen.getAllByRole("textbox") as HTMLInputElement[];
  it("starts from an idea and opens its table", async () => {
    render(<Experiments />);
    fireEvent.click(await screen.findByRole("button", { name: "A bad night" }));
    expect(blanks().map((x) => x.value)).toEqual(["after a bad night", "after a good one"]);
    fireEvent.click(screen.getByRole("radio", { name: "8" }));
    fireEvent.click(button(/Start this experiment/));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/my-heart/experiments/x1"));
    expect((await store.experiments())[0]).toMatchObject({ design: "groups", each: 8, sides: ["after a bad night", "after a good one"], openedAt: null });
  });
  it("won't test a medicine, and puts 112 first when a symptom is typed", async () => {
    render(<Experiments />);
    await screen.findByRole("button", { name: "Coffee" });
    fireEvent.change(blanks()[0], { target: { value: "after my amlodipine" } });
    expect(screen.getByRole("alert").textContent).toMatch(/^Not for medicines/);
    expect(button(/Start this experiment/)).toHaveProperty("disabled", true);
    fireEvent.change(blanks()[0], { target: { value: "when I have chest pain" } });
    expect(within(screen.getByTestId("emergency")).getByRole("link", { name: /112/ })).toBeTruthy();
    expect(button(/Start this experiment/)).toHaveProperty("disabled", true);
  });
  it("needs two different sides", async () => {
    render(<Experiments />);
    await screen.findByRole("button", { name: "Coffee" });
    fireEvent.change(blanks()[1], { target: { value: "After  coffee" } });
    fireEvent.click(button(/Start this experiment/));
    expect(screen.getByRole("alert").textContent).toMatch(/Both sides say the same/);
    expect(nav.push).not.toHaveBeenCalled();
  });
  it("lists where each one stands, for the person chosen", async () => {
    const { e } = await seed(5, 5);
    render(<Experiments />);
    expect((await screen.findByRole("link", { name: /after coffee than before it/ })).textContent).toContain("All in, and ready to turn over.");
    await act(async () => { await store.openExperiment(e.id); heard.forEach((f) => f()); });
    expect(await screen.findByText("Your heart beats faster after coffee than before it.")).toBeTruthy();
  });
});

describe("the example and the reason", () => {
  it("plays on a real person's readings, then offers one that can't tell", async () => {
    render(<Played />);
    fireEvent.click(button("Turn them over"));
    expect(await screen.findByRole("heading", { name: "His heart beats slower in the small hours than around midday." }, { timeout: 4500 })).toBeTruthy();
    fireEvent.click(button(/Now one that can’t tell/));
    fireEvent.click(button("Turn them over"));
    expect(await screen.findByRole("heading", { name: "These readings can’t tell them apart." }, { timeout: 4500 })).toBeTruthy();
    // somebody else's readings are not links into this person's My heart
    expect(screen.queryByRole("link", { name: /beats a minute/ })).toBeNull();
  }, 12000);
  it("draws the wrong ones it counts", () => {
    render(<Checked />);
    for (const box of screen.getAllByRole("img")) expect(box.querySelectorAll("[data-wrong]").length).toBe(Number(/(\d+) claimed/.exec(box.getAttribute("aria-label")!)![1]));
  });
});
