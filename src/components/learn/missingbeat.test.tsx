import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import h1222 from "../../../public/examples/block/1222.json";
import h8048 from "../../../public/examples/block/8048.json";
import normal from "../../../public/examples/ptbxl00057_norm.json";
import { PrintSheet } from "@/components/keep/PrintSheet";
import { StatementRow } from "@/components/reading/CallList";
import { Opening } from "@/components/reading/Opening";
import { SeeYourHeart } from "@/components/see";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { MissingBeat } from "./MissingBeat";

const page = (x: React.ReactNode) => render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}>{x}</PrefsProvider>);
let ok = true;
beforeEach(() => {
  ok = true;
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (u: string) => (/block/.test(u) ? { ok, status: ok ? 200 : 500, json: async () => (u.includes("8048") ? h8048 : h1222) } : { ok: false, status: 404, json: async () => ({}) })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the beat that goes missing", () => {
  it("says in words what the ladder draws, from the recording's own times", async () => {
    page(<MissingBeat />);
    expect(await screen.findByText(/answers later and later: \d{3}, \d{3} and \d{3} milliseconds/)).toBeTruthy();
    const items = screen.getAllByText(/^Signal \d+:/).map((x) => x.textContent!);
    expect(items).toHaveLength(10); expect(items.filter((x) => /no beat followed/.test(x))).toHaveLength(2);
    const said = /later: (\d+), (\d+) and (\d+)/.exec(document.body.textContent!)!.slice(1);
    expect(items.slice(0, 3).map((x) => /(\d+) ms/.exec(x)![1])).toEqual(said);
  });
  it("moves with the slider: the stopwatch runs, then says no beat", async () => {
    page(<MissingBeat />);
    const slider = await screen.findByRole("slider", { name: "Moment in the recording" }), took = document.querySelector(".stage-took b")!;
    fireEvent.change(slider, { target: { value: "120" } });
    expect(took.textContent).toMatch(/^\d+ ms$/); expect(took.hasAttribute("data-run")).toBe(true);
    fireEvent.change(slider, { target: { value: "400" } });
    expect(took.textContent).toBe("No beat"); expect(screen.getByText("this signal stopped at the gate")).toBeTruthy();
  });
  it("opens the second heart, and says so when a recording can't be opened", async () => {
    page(<MissingBeat />);
    await screen.findByRole("slider", { name: "Moment in the recording" });
    ok = false; fireEvent.click(screen.getByRole("button", { name: "One in three" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not be opened/);
    ok = true; fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/opens for one signal in three/)).toBeTruthy();
    expect(screen.getAllByText(/no beat followed/)).toHaveLength(10);
  });
});

describe("in a person's own reading", () => {
  const likely = { status: "ok", statements: [{ code: "2AVB", name: "Second-degree AV block", call: "likely" }] };
  const own = { display: { fs: h1222.fs, leads: h1222.leads, units: "uV", signal: h1222.uv[0].map((_, i) => h1222.uv.map((l) => l[i])) }, measurements: { ok: true, pr_ms: 300, qrs_ms: 90, qt_ms: 400 }, diagnosis: likely };
  it("draws the ladder and lets them see the lost beat", async () => {
    page(<SeeYourHeart analysis={own as never} />);
    const card = screen.getByRole("region", { name: "Every signal, one by one" });
    expect(card.textContent).toMatch(/10 signals set out from the upper chambers\. 8 made a beat; 2 didn’t\./);
    expect(within(card).getAllByText(/^Signal/)).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "Show the beat that went missing" }));
    await waitFor(() => expect(screen.getByText(/this signal stops in the middle of the heart/)).toBeTruthy());
  });
  const weak = { code: "2AVB", name: "Second degree AV block", probability: 0.04, call: "likely", threshold: null, flagged: false, test_auc: 0.99, in_testing: { word: "possible", right: 1, calls: 8, share: null, ci95: null } };
  const reading = { ...(normal as object), ...own, diagnosis: { status: "ok", statements: [weak], notes: [] } } as never;
  it("opens the reading with it, counts the beats with their pauses, and links to each signal", () => {
    page(<Opening a={reading} title="mine.csv" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Beats go missing here.");
    expect(screen.getByText(/2 of the 10 signals/)).toBeTruthy(); expect(screen.getByRole("link", { name: "See them one by one" }).getAttribute("href")).toBe("#see-ladder");
    expect(document.querySelector(".rd-bpm")!.textContent).toBe("45 beats a minute"); expect(screen.queryByText(/Possible, but weaker/)).toBeNull();
  });
  it("tells the doctor, with every PR, and says beside the finding that the trace shows it", () => {
    page(<PrintSheet meta={{ id: "a", personId: "p", title: "Mine", savedAt: "2026-12-29T10:00:00Z", recordedAt: null, bytes: 1, summary: { status: "ok", likely: [], cantTell: 0 } } as never} analysis={reading} personName="" />);
    expect(screen.getByTestId("print-safety").textContent).toMatch(/2 of 10 P waves with no QRS after them\. PR in ms, one by one: \d+, \d+, \d+, lost, /);
    cleanup();
    page(<ul><StatementRow s={weak as never} group="possible" analysis={reading} /></ul>);
    expect(screen.getByText("Here the trace shows it too:").parentElement!.textContent).toMatch(/2 of 10 signals/);
  });
  it("in still frames, tells the lost beat in three", () => {
    page(<SeeYourHeart analysis={own as never} />);
    fireEvent.click(screen.getByRole("button", { name: "Show the beat that went missing" }));
    expect(within(screen.getByTestId("still-frames")).getAllByRole("listitem").map((x) => /no beat this time/.test(x.textContent!))).toEqual([false, false, true]);
  });
  it("shows neither when the call has no lost signal behind it", () => {
    page(<SeeYourHeart analysis={{ ...(normal as object), diagnosis: likely } as never} />);
    expect(screen.queryByText("Every signal, one by one")).toBeNull();
    expect(screen.queryByRole("button", { name: /went missing/ })).toBeNull();
    expect(screen.queryByText(/a beat goes missing/)).toBeNull();
  });
});
