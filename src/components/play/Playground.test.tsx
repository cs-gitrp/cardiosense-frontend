import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import bundleJson from "../../../public/models/light/bundle.json";
import presets from "@/lib/play/fixtures/preset-readings.json";
import { familiarity } from "@/lib/play/familiar";
import { DEFAULTS } from "@/lib/play/generator";
import type { LightBundle } from "@/lib/play/model";
import type { ReaderReply, ReaderRequest } from "@/lib/play/reader-protocol";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { Playground } from "./Playground";
import type { WorkerLike } from "./useModelReader";

const bundle = bundleJson as unknown as LightBundle;
type Preset = keyof typeof presets.presets;

/** A worker that answers like the real one, with readings Node recorded for the presets (fixtures). */
function fakeWorker(log: ReaderRequest[]) {
  let listener: ((e: MessageEvent<ReaderReply>) => void) | null = null;
  const send = (m: ReaderReply) => listener?.({ data: m } as MessageEvent<ReaderReply>);
  const w: WorkerLike & { ready(): void; answer(preset?: Preset): void } = {
    postMessage: (m) => { log.push(m); },
    addEventListener: (_t, fn) => { listener = fn; },
    terminate: () => {},
    ready: () => send({ type: "ready", bundle, loadMs: 12, fetchMs: 5, backend: "wasm" }),
    answer: (preset: Preset = "normal") => {
      const req = [...log].reverse().find((m) => m.type === "read") as Extract<ReaderRequest, { type: "read" }>;
      const r = presets.presets[preset];
      send({
        type: "reading", id: req.id, params: req.params, ms: 40,
        statements: bundle.statements.map((s, j) => ({ code: s.code, name: s.name, p: r.p[j], call: r.calls[j] as never, threshold: s.threshold, testAuc: s.test_auc })),
      });
    },
  };
  return w;
}

function setup(lens: Lens = "me", lang: Lang = "en") {
  const log: ReaderRequest[] = [];
  const w = fakeWorker(log);
  const create = () => w;
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}><Playground createWorker={create} /></PrefsProvider>);
  return { w, log };
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true, writable: true,
    value: (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }),
  });
});
afterEach(() => cleanup());

describe("<Playground>", () => {
  it("asks the worker to load, shows loading, then reads the current settings once ready", async () => {
    const { w, log } = setup();
    expect(log[0]).toEqual({ type: "load", base: window.location.origin });
    expect(screen.getByText(/Loading the model/)).toBeTruthy();
    await act(async () => w.ready());
    const read = log.find((m) => m.type === "read") as Extract<ReaderRequest, { type: "read" }>;
    expect(read.params).toEqual(DEFAULTS);
    await act(async () => w.answer());
    expect(screen.getByRole("list", { name: "Top findings" })).toBeTruthy();
    expect(screen.getByText(/Read in your browser by ptbxl71-light 1\.1\.0/)).toBeTruthy();
  });

  it("Me lens: calls without numbers; the watched finding explained in plain words", async () => {
    const { w } = setup("me");
    await act(async () => w.ready());
    await act(async () => w.answer("firstDegree"));
    const watch = screen.getByRole("region", { name: "Watch one finding" });
    expect(within(watch).getByText("First degree AV block")).toBeTruthy();
    expect(within(watch).getAllByText("Likely").some((el) => el.closest(".chip"))).toBe(true);
    expect(within(watch).queryByText(/probability/)).toBeNull();
    expect(within(watch).getByText(/longer than usual to pass from the upper to the lower chambers/)).toBeTruthy();
    expect(within(watch).getByText("Drag PR past 200 ms.")).toBeTruthy();
  });

  it("Learner lens: the library's criteria; Clinician lens: p, cut-off and the conformal q", async () => {
    let s = setup("learner");
    await act(async () => s.w.ready());
    await act(async () => s.w.answer("firstDegree"));
    expect(screen.getByText(/PR interval longer than 200 ms/)).toBeTruthy();
    cleanup();
    s = setup("clinician");
    await act(async () => s.w.ready());
    await act(async () => s.w.answer("firstDegree"));
    const watch = screen.getByRole("region", { name: "Watch one finding" });
    const p = presets.presets.firstDegree.p[bundle.statements.findIndex((x) => x.code === "1AVB")];
    expect(within(watch).getByText(`probability ${p.toFixed(4)}`)).toBeTruthy();
    expect(within(watch).getByText("q⁺ / q⁻")).toBeTruthy();
    expect(within(watch).getByText(/likely above 0\.\d{3} · unlikely below 0\.\d{3}/)).toBeTruthy();
  });

  it("speaks Hinglish, with the same numbers", async () => {
    const { w } = setup("me", "hinglish");
    await act(async () => w.ready());
    await act(async () => w.answer());
    expect(screen.getByRole("heading", { name: "Model kya padhta hai" })).toBeTruthy();
    expect(screen.getByText("Ek finding par nazar rakhiye")).toBeTruthy();
    expect(screen.getByText("70 bpm")).toBeTruthy();
  });

  it("a preset sets the sliders and the watched finding, and is read", async () => {
    const { w, log } = setup();
    await act(async () => w.ready());
    await act(async () => w.answer());
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Wide QRS" })); });
    expect(screen.getByRole("button", { name: "Wide QRS" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText("QRS width") as HTMLInputElement).value).toBe("160");
    expect(screen.getByRole("radio", { name: "CRBBB" }).getAttribute("aria-checked")).toBe("true");
    await act(async () => new Promise((r) => setTimeout(r, 300)));
    const last = [...log].reverse().find((m) => m.type === "read") as Extract<ReaderRequest, { type: "read" }>;
    expect(last.params.qrs).toBe(160);
  });

  it("warns when the settings leave the range of real ECGs, and says why", async () => {
    setup();
    expect(screen.getByText("Every setting is inside the range real ECGs show.")).toBeTruthy();
    await act(async () => { fireEvent.change(screen.getByLabelText("Heart rate"), { target: { value: "190" } }); });
    expect(screen.getByText("This no longer looks like a real ECG")).toBeTruthy();
    expect(screen.getByText(/Heart rate 190 bpm \(real ECGs: 44 to 146\)/)).toBeTruthy();
  });

  it("says plainly when the model cannot run, and keeps the trace", () => {
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}>
      <Playground createWorker={() => { throw new Error("no Web Workers"); }} />
    </PrefsProvider>);
    expect(screen.getByRole("alert").textContent).toMatch(/could not run in this browser \(no Web Workers\)/);
    expect(screen.getByRole("heading", { name: "The 12 leads" })).toBeTruthy();
  });
});

describe("familiarity rule", () => {
  it("passes every preset", () => {
    for (const id of Object.keys(presets.presets) as Preset[]) expect(familiarity(presets.presets[id].params as never).familiar, id).toBe(true);
  });
  it("flags each kind of setting outside real ECGs", () => {
    const keys = (p: Partial<typeof DEFAULTS>) => familiarity({ ...DEFAULTS, ...p }).reasons.map((r) => r.key);
    expect(keys({ hr: 40 })).toContain("hr");
    expect(keys({ pr: 300 })).toContain("pr");
    expect(keys({ pr: 300, rhythm: "af" })).not.toContain("pr"); // no P waves, no PR
    expect(keys({ qrs: 200 })).toContain("qrs");
    expect(keys({ qt: 560 })).toEqual(expect.arrayContaining(["qt", "qtc"]));
    expect(keys({ axis: 160 })).toContain("axis");
    expect(keys({ st: 0.45 })).toContain("stUp");
    expect(keys({ st: -0.4 })).toContain("stDown");
    expect(keys({ hr: 140, qt: 420 })).toContain("overlap");
  });
  it("uses the PTB-XL+ percentiles as its bounds", () => {
    expect(familiarity({ ...DEFAULTS, hr: 146, qt: 300 }).familiar).toBe(true);
    expect(familiarity({ ...DEFAULTS, hr: 147, qt: 300 }).reasons).toEqual([{ key: "hr", value: 147, lo: 44, hi: 146.01 }]);
  });
});
