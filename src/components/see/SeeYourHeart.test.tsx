import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import example from "../../../public/examples/ptbxl00057_norm.json";
import shortFixture from "@/lib/cardiosense/fixtures/norm.json";
import afib from "@/lib/see/fixtures/afib.json";
import crbbb from "@/lib/see/fixtures/crbbb.json";
import pvc from "@/lib/see/fixtures/pvc.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { SeeYourHeart } from "./SeeYourHeart";
import { TONES } from "./HearIt";
import { advance, createBeatClock } from "./clock";
import { project, VIEWS } from "./VectorLoop";

const A = (x: unknown) => x as Analysis;
function renderIn(lens: Lens, ui: React.ReactElement, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}

function mockMatchMedia(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (q: string) => ({
      matches: reduce && q.includes("reduced-motion"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }),
  });
}

beforeEach(() => mockMatchMedia(false));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("<SeeYourHeart> on the stored example", () => {
  it("Me lens: plain words, the honest label, and a written rhythm", () => {
    renderIn("me", <SeeYourHeart analysis={A(example)} />);
    expect(screen.getByRole("heading", { name: "See your heart" })).toBeTruthy();
    expect(screen.getByText(/Made from \d+ of your beats/)).toBeTruthy();
    expect(screen.getByText("An illustration timed by your measurements, not an image of your heart.")).toBeTruthy();
    expect(screen.getByText("Top chambers")).toBeTruthy();
    expect(screen.queryByText("RA")).toBeNull();
    expect(screen.getByTestId("rhythm-description").textContent).toMatch(/^1[01] beats in 10 seconds\. Evenly spaced, about 6[45] per minute\.$/);
    expect(screen.getByText(/The main sweep points down and to your left/)).toBeTruthy();
  });

  it("Learner lens: wave names and anatomy", () => {
    renderIn("learner", <SeeYourHeart analysis={A(example)} />);
    expect(screen.getByText(/The median of \d+ beats in lead II/)).toBeTruthy();
    expect(screen.getByText("RA")).toBeTruthy();
    expect(screen.getByText(/QRS axis \d+°: normal axis/)).toBeTruthy();
    const slider = screen.getByRole("slider", { name: "Moment in the beat" });
    fireEvent.change(slider, { target: { value: "0" } });
    expect(slider.getAttribute("aria-valuetext")).toBe("0 ms: QRS: the ventricles depolarise, septum first");
    fireEvent.change(slider, { target: { value: "-150" } });
    expect(slider.getAttribute("aria-valuetext")).toMatch(/P wave/);
  });

  it("Clinician lens: the measured timings, both axes and the citation", () => {
    renderIn("clinician", <SeeYourHeart analysis={A(example)} />);
    expect(screen.getByText(/PR 179 ms measured, QRS 87 ms measured, QT 411 ms measured/)).toBeTruthy();
    expect(screen.getByText(/Frontal QRS axis 3\d° by the 12-lead method .* the API measured 35°/)).toBeTruthy();
    expect(screen.getByText(/Kors JA et al\. Eur Heart J 1990/)).toBeTruthy();
    expect(screen.getByTestId("rhythm-description").textContent).toMatch(/Median RR \d+ ms; RR variation \(CV\) \d+\.\d%\./);
  });

  it("Hinglish: same tools, Hinglish words, numbers untouched", () => {
    renderIn("me", <SeeYourHeart analysis={A(example)} />, "hinglish");
    expect(screen.getByRole("heading", { name: "Apna dil dekhein" })).toBeTruthy();
    expect(screen.getByText("Aapke measurements se timed ek illustration, aapke dil ki tasveer nahi.")).toBeTruthy();
    expect(screen.getByTestId("rhythm-description").textContent).toMatch(/^10 seconds mein 1[01] beats\. Barabar doori par, lagbhag 6[45] per minute\.$/);
  });

  it("offers the three loop views and turns by keyboard", () => {
    renderIn("learner", <SeeYourHeart analysis={A(example)} />);
    const views = screen.getByRole("group", { name: "View" });
    expect(within(views).getByRole("button", { name: "Front" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(views).getByRole("button", { name: "From the side" }));
    expect(within(views).getByRole("button", { name: "From the side" }).getAttribute("aria-pressed")).toBe("true");
    const canvas = screen.getByRole("img", { name: /3D loop of the typical beat/ });
    fireEvent.keyDown(canvas, { key: "ArrowLeft" });
    expect(within(views).getAllByRole("button").every((r) => r.getAttribute("aria-pressed") === "false")).toBe(true);
    fireEvent.click(within(views).getByRole("button", { name: "Front" }));
    expect(within(views).getByRole("button", { name: "Front" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("variants from likely findings", () => {
  it("right bundle branch block: the right side late, its branch drawn blocked", () => {
    renderIn("learner", <SeeYourHeart analysis={A(crbbb)} />);
    expect(screen.getByText(/the right branch conducts nothing/)).toBeTruthy();
    expect(screen.getByText("blocked")).toBeTruthy();
  });
  it("atrial fibrillation: quivering atria and irregular spacing, no P timing", () => {
    renderIn("me", <SeeYourHeart analysis={A(afib)} />);
    expect(screen.getByText(/the top chambers quiver all the time/)).toBeTruthy();
    expect(screen.getByTestId("rhythm-description").textContent).toMatch(/Irregular spacing: the gaps between beats range from \d\.\d\d to \d\.\d\d seconds\./);
  });
  it("early beats: a switch to see one", () => {
    renderIn("me", <SeeYourHeart analysis={A(pvc)} />);
    const btn = screen.getByRole("button", { name: "Show the early beat" });
    fireEvent.click(btn);
    expect(screen.getByText(/An early beat starts in a bottom chamber on its own/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show the usual beat" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("what it can't show", () => {
  it("says the recording is too short instead of drawing a guess", () => {
    renderIn("me", <SeeYourHeart analysis={A(shortFixture)} />);
    expect(screen.getByText(/too short to build a typical beat/)).toBeTruthy();
    expect(screen.queryByRole("slider")).toBeNull();
  });
  it("draws only the front view without chest leads", () => {
    const a = A(example);
    const keep = new Set([0, 1, 2, 3, 4, 5]);
    const limb = { ...a, display: { ...a.display, signal: a.display.signal.map((r) => r.map((v, i) => (keep.has(i) ? v : null))) } };
    renderIn("learner", <SeeYourHeart analysis={limb} />);
    expect(screen.getByText(/only the front view can be drawn/)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "View" })).toBeNull();
  });
});

describe("reduced motion", () => {
  it("shows still, labelled frames and never plays by itself", () => {
    mockMatchMedia(true);
    const observe = vi.fn();
    vi.stubGlobal("IntersectionObserver", class {
      cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) { this.cb = cb; }
      observe() { observe(); this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
      disconnect() {}
    });
    renderIn("learner", <SeeYourHeart analysis={A(example)} />);
    const frames = screen.getByTestId("still-frames");
    expect(within(frames).getAllByRole("listitem")).toHaveLength(5);
    expect(within(frames).getByText(/P wave: the atria depolarise/)).toBeTruthy();
    expect(within(frames).getByText(/T wave: the ventricles repolarise/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play the beat" }).getAttribute("aria-pressed")).toBe("false");
  });
  it("plays the beat by itself when on screen, if motion is fine", () => {
    vi.stubGlobal("IntersectionObserver", class {
      cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) { this.cb = cb; }
      observe() { this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
      disconnect() {}
    });
    renderIn("learner", <SeeYourHeart analysis={A(example)} />);
    expect(screen.queryByTestId("still-frames")).toBeNull();
    expect(screen.getByRole("button", { name: "Pause the beat" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Hear it", () => {
  class FakeCtx {
    static made = 0;
    static tones: { freq: number; when: number }[] = [];
    currentTime = 0;
    destination = {};
    state = "running";
    constructor() { FakeCtx.made++; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() {
      const o = {
        type: "sine",
        frequency: { setValueAtTime: (f: number, when: number) => FakeCtx.tones.push({ freq: f, when }) },
        connect() {}, start() {}, stop() {},
      };
      return o;
    }
  }
  beforeEach(() => { FakeCtx.made = 0; FakeCtx.tones = []; });

  it("never plays on its own; on play, one tone per beat, early beats higher", () => {
    vi.stubGlobal("AudioContext", FakeCtx);
    renderIn("me", <SeeYourHeart analysis={A(pvc)} />);
    expect(FakeCtx.made).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Play the sound" }));
    expect(FakeCtx.made).toBe(1);
    const beats = screen.getByRole("list", { name: /Beats over 10 seconds/ });
    const items = within(beats).getAllByRole("listitem");
    expect(FakeCtx.tones).toHaveLength(items.length);
    const early = items.filter((i) => i.getAttribute("data-kind") === "early").length;
    const different = items.filter((i) => i.getAttribute("data-kind") === "different").length;
    expect(early + different).toBeGreaterThan(0);
    expect(FakeCtx.tones.filter((x) => x.freq === TONES.early.freq)).toHaveLength(early);
    expect(FakeCtx.tones.filter((x) => x.freq === TONES.different.freq)).toHaveLength(different);
    // tones keep the beats' own spacing
    const gaps = FakeCtx.tones.slice(1).map((x, i) => x.when - FakeCtx.tones[i].when);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(0.2);
    expect(screen.getByRole("button", { name: "Pause the sound" })).toBeTruthy();
  });

  it("at 2x the tones come twice as close", () => {
    vi.stubGlobal("AudioContext", FakeCtx);
    renderIn("me", <SeeYourHeart analysis={A(example)} />);
    fireEvent.click(screen.getByRole("radio", { name: "2×" }));
    fireEvent.click(screen.getByRole("button", { name: "Play the sound" }));
    const span = FakeCtx.tones[FakeCtx.tones.length - 1].when - FakeCtx.tones[0].when;
    expect(span).toBeGreaterThan(3.5);
    expect(span).toBeLessThan(5);
  });

  it("respects mute: no audio at all, remembered", () => {
    vi.stubGlobal("AudioContext", FakeCtx);
    renderIn("me", <SeeYourHeart analysis={A(example)} />);
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(screen.getByText(/Muted: the beats still light up/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Play the sound" }));
    expect(FakeCtx.made).toBe(0);
    expect(window.localStorage.getItem("cs-see-mute")).toBe("1");
  });

  it("without Web Audio, says so and keeps the description", () => {
    vi.stubGlobal("AudioContext", undefined);
    renderIn("me", <SeeYourHeart analysis={A(example)} />);
    expect(screen.getByText(/Sound isn't available in this browser/)).toBeTruthy();
    expect(screen.getByTestId("rhythm-description").textContent).toMatch(/beats in 10 seconds/);
  });
});

describe("clock and camera", () => {
  it("wraps the beat and notifies", () => {
    const c = createBeatClock(-300, 500);
    const seen: number[] = [];
    c.subscribe((v) => seen.push(v));
    act(() => c.set(100));
    expect(seen).toEqual([100]);
    expect(c.get()).toBe(100);
    c.set(9999);
    expect(c.get()).toBe(500);
    expect(advance(450, 100, 1, -300, 500)).toBe(-250);
    expect(advance(0, 100, 0.25, -300, 500)).toBe(25);
  });
  it("puts the patient's left on the right in the front view, the back on the right from the side", () => {
    const f = VIEWS.frontal;
    expect(project([1, 0, 0], f.yaw, f.pitch)[0]).toBeCloseTo(1);
    expect(project([0, 1, 0], f.yaw, f.pitch)[1]).toBeCloseTo(1);
    const s = VIEWS.sagittal;
    expect(project([0, 0, 1], s.yaw, s.pitch)[0]).toBeCloseTo(1);
    const h = VIEWS.horizontal;
    expect(project([0, 0, -1], h.yaw, h.pitch)[1]).toBeCloseTo(1); // from above: the front is at the bottom
  });
});
