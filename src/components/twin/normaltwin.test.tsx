import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Analysis } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { LENSES, type Lens } from "@/lib/prefs/prefs";
import { range, spanAt, tracePath } from "./BeatMorph";
import states from "./fixtures/states.json";
import { firstLead, marksOn, NormalTwin } from "./NormalTwin";
import { twinOf, type Twin } from "./types";
import { differenceText, UNAVAILABLE_TITLE } from "./words";

// real answers of GET /v1/samples/{name}/analyze
const S = states as unknown as Record<string, { label: string; twin: Twin }>;
const get = (k: string) => structuredClone(S[k].twin);
const all = Object.entries(S);

let frames: FrameRequestCallback[] = [];
const frame = (ts: number) => act(() => { const now = frames; frames = []; now.forEach((f) => f(ts)); });
const t = () => Number(screen.getByTestId("twin-trace").getAttribute("data-t"));

function media(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true, writable: true,
    value: (q: string) => ({ matches: reduce && q.includes("reduced-motion"), media: q, addEventListener() {}, removeEventListener() {} }),
  });
}
beforeEach(() => {
  media(false);
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const show = (twin: Twin | null | undefined, lens: Lens = "learner", extra = {}) =>
  render(<NormalTwin twin={twin} lens={lens} {...extra} />);

describe("the stored answers", () => {
  it("cover the states the component has", () => {
    const st = new Set(all.map(([, v]) => v.twin.status));
    expect(st).toEqual(new Set(["ok", "reads_normal", "unavailable"]));
    expect(all.some(([, v]) => v.twin.p_wave && !v.twin.p_wave.compared)).toBe(true);
  });

  it.each(all)("%s renders in every lens, always saying whose ECG it is", (_, { twin }) => {
    for (const lens of LENSES) {
      const { container, unmount } = show(twin, lens);
      expect(container.textContent).not.toMatch(/undefined|NaN|\bnull\b|\[object/);
      if (twin.status !== "unavailable") {
        expect(screen.getByText(/another person's real ECG/)).toBeTruthy();
        expect(screen.getByRole("link", { name: /PTB-XL/ })).toBeTruthy();
        expect(container.textContent).toContain("CC BY 4.0");
      }
      unmount();
    }
  });
});

describe("a twin with differences", () => {
  it("opens on your beat, marks the QRS and says how much wider it is", () => {
    const twin = get("clbbb");
    const d = twin.differences.find((x) => x.feature === "qrs_ms")!;
    expect(d.notable).toBe(true);
    show(twin);
    expect(t()).toBe(0);
    expect(screen.getByText(/^Showing your beat/)).toBeTruthy();
    expect(screen.getByTestId("twin-mark-QRS")).toBeTruthy();
    expect(screen.getByText(d.text)).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/Marked: .*QRS/);
  });

  it("morphs to the twin and back, and turns round mid-way without a jump", () => {
    show(get("clbbb"));
    const button = screen.getByRole("button", { name: "Show the normal twin" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    frame(0);
    frame(350);
    expect(t()).toBeCloseTo(0.5, 1);
    const mid = t();
    fireEvent.click(button);
    frame(1000);
    expect(Math.abs(t() - mid)).toBeLessThan(0.05);
    frame(3000);
    expect(t()).toBe(0);
    fireEvent.click(button);
    frame(0);
    frame(5000);
    expect(t()).toBe(1);
    expect(screen.getByText(/^Showing the normal twin/)).toBeTruthy();
  });

  it("switches leads with native radio buttons", () => {
    show(get("clbbb"));
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios).toHaveLength(12);
    const before = screen.getByTestId("twin-trace").innerHTML;
    fireEvent.click(radios[0]);
    expect(radios[0].checked).toBe(true);
    expect(screen.getByText(/, lead I$/)).toBeTruthy();
    expect(screen.getByTestId("twin-trace").innerHTML).not.toBe(before);
  });

  it("with reduced motion shows both beats, still, side by side", () => {
    media(true);
    show(get("clbbb"));
    expect(screen.getByTestId("twin-still")).toBeTruthy();
    expect(screen.getAllByTestId("twin-trace").map((e) => e.getAttribute("data-t"))).toEqual(["0.000", "1.000"]);
    expect(screen.queryByRole("button", { name: "Show the normal twin" })).toBeNull();
    expect(frames).toHaveLength(0);
  });

  it("lists the numbers of both people", () => {
    const twin = get("clbbb");
    show(twin, "clinician");
    const row = within(screen.getByRole("table")).getByRole("row", { name: /^QRS \d/ });
    const d = twin.differences.find((x) => x.feature === "qrs_ms")!;
    expect(row.textContent).toContain(`${Math.round(d.you)} ms`);
    expect(row.textContent).toContain(`${Math.round(d.twin)} ms`);
    expect(row.textContent).toContain(`+${Math.round(d.diff)} ms`);
  });

  it("a lead that could not be read cannot be picked", () => {
    const twin = get("clbbb");
    twin.beat!.you[7] = null;
    show(twin);
    expect((screen.getByRole("radio", { name: /V2/ }) as HTMLInputElement).disabled).toBe(true);
    twin.beat!.you = twin.beat!.you.map((x, i) => (i === 3 ? x : null));
    expect(firstLead(twin, twin.beat!)).toBe(3);
  });
});

describe("the other states", () => {
  it("a normal reading marks nothing and says there is little to show", () => {
    const { container } = show(get("norm"), "me");
    expect(screen.getByText(/little to show/)).toBeTruthy();
    expect(container.querySelector("[data-testid^=twin-mark]")).toBeNull();
    expect(container.querySelector("li")).toBeNull();
  });

  it("atrial fibrillation: no P or PR comparison, and why", () => {
    const twin = get("afib");
    expect(twin.p_wave!.compared).toBe(false);
    show(twin);
    expect(screen.getByText(twin.p_wave!.reason!)).toBeTruthy();
    expect(screen.queryByRole("rowheader", { name: /PR/ })).toBeNull();
  });

  it("an abnormal reading with nothing notable does not sound like an all-clear", () => {
    const twin = get("clbbb");
    twin.segments.forEach((s) => { s.notable = false; s.leads = []; });
    twin.differences.forEach((d) => { d.notable = false; });
    show(twin);
    expect(screen.getByText(/does not undo the reading/)).toBeTruthy();
  });

  it.each(Object.keys(UNAVAILABLE_TITLE))("no twin (%s): a heading and the reason", (code) => {
    const twin: Twin = { ...get("partial"), reason: { code, text: "Because of this." } };
    show(twin);
    expect(screen.getByText(UNAVAILABLE_TITLE[code])).toBeTruthy();
    expect(screen.getByText("Because of this.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("loading, an older saved reading, and a server without the library", () => {
    show(undefined, "me", { loading: true });
    expect(screen.getByRole("status")).toBeTruthy();
    cleanup();
    show(undefined);
    expect(screen.getByText(/saved before the comparison existed/)).toBeTruthy();
    cleanup();
    show(null);
    expect(screen.getByText(/not available on this server/)).toBeTruthy();
  });

  it("uses the person's lens when none is given", () => {
    render(<PrefsProvider initial={{ theme: "light", lens: "clinician", lang: "en" }}><NormalTwin twin={get("clbbb")} /></PrefsProvider>);
    expect(screen.getByText(/nearest cardiologist-labelled normal ECG/)).toBeTruthy();
  });
});

describe("the pieces", () => {
  it("twinOf tells a missing field from a missing library, and refuses what it does not know", () => {
    const a = (x: object) => x as Analysis;
    expect(twinOf(a({}))).toBeUndefined();
    expect(twinOf(a({ twin: null }))).toBeNull();
    expect(twinOf(a({ twin: { ...get("norm"), version: 2 } }))).toBeNull();
    expect(twinOf(a({ twin: { ...get("norm"), beat: null } }))).toBeNull();
    expect(twinOf(a({ twin: get("partial") }))?.status).toBe("unavailable");
  });

  it("a duration marks every lead, a wave height only its own", () => {
    const twin = get("clbbb");
    twin.segments.forEach((s) => { s.notable = s.id === "QRS" || s.id === "T"; s.leads = s.id === "T" ? ["V2"] : []; });
    twin.differences.forEach((d) => { d.notable = d.feature === "qrs_ms"; });
    expect(marksOn(twin, "II").map((s) => s.id)).toEqual(["QRS"]);
    expect(marksOn(twin, "V2").map((s) => s.id)).toEqual(["QRS", "T"]);
  });

  it("the path interpolates and breaks at gaps", () => {
    const a = [0, 0, null, 0, 0], b = [1, 1, 1, 1, 1];
    expect(tracePath(a, b, 0.5, 250, 2, 1).match(/M/g)).toHaveLength(2);
    expect(tracePath(a, b, 0, 250, 2, 1)).toContain(" 10.00");
    expect(tracePath(a, b, 1, 250, 2, 1)).toContain(" 0.00");
    const r = range([0, 1.2], [-0.8, 0]);
    expect(r.top).toBeGreaterThan(1.2);
    expect(r.bottom).toBeLessThan(-0.8);
  });

  it("a mark moves from your segment to theirs", () => {
    const s = { you_ms: [0, 140], twin_ms: [0, 100] } as never;
    expect(spanAt(s, 0)).toEqual([0, 140]);
    expect(spanAt(s, 0.5)).toEqual([0, 120]);
    expect(spanAt({ you_ms: null, twin_ms: null } as never, 0)).toBeNull();
  });

  it("every difference has a sentence in every lens", () => {
    for (const [, { twin }] of all) for (const d of twin.differences) for (const lens of LENSES) {
      expect(differenceText(d, lens)).toMatch(/\.$/);
      if (lens === "me") expect(differenceText(d, lens)).not.toMatch(/QRS|QTc|\bST\b/);
    }
  });
});
