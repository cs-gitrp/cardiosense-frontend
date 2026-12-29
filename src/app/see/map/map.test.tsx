import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import golden from "@/lib/cardiosense/hood/fixtures/map-golden.json";
import samples from "@/lib/cardiosense/fixtures/samples.json";
import { resetMapCache } from "@/components/hood/MapParts";
import { LAST_PLACEMENT_KEY, WhereYouLand } from "@/components/hood/WhereYouLand";
import type { MapPlacement } from "@/lib/cardiosense/hood/map";
import type { Analysis } from "@/lib/cardiosense/types";
import { inventedNumbers, pageText } from "@/lib/cardiosense/hood/testFacts";
import MapRoom from "./MapRoom";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));

const PUBLIC = resolve(__dirname, "../../../../public");
const meta = JSON.parse(readFileSync(resolve(PUBLIC, "map/meta.json"), "utf8"));
let failMap = false;
beforeEach(() => {
  query = "";
  failMap = false;
  resetMapCache();
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = String(url);
    if (u === "/examples/samples.json") return new Response(JSON.stringify(samples));
    if (u.startsWith("/map/")) {
      if (failMap) return new Response("", { status: 404 });
      const b = readFileSync(resolve(PUBLIC, u.slice(1)));
      return new Response(b);
    }
    return new Response("{}", { status: 404 });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ui = (el: React.ReactElement, lens: Lens = "me", lang: Lang = "en") =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{el}</PrefsProvider>);

/** A placement as the API sends it (neighbour ids of the AF demo from the served golden file; labels made up). */
const placement: MapPlacement = {
  version: 1, k: 15, glow: 5, position: golden.ptbxl08215_afib.position as [number, number, number],
  neighbours: golden.ptbxl08215_afib.neighbours.map((id, i) => ({ ecg_id: id, fold: 3, distance: 9 + i / 10, dominant: i === 2 ? "NORM" : "AFIB", superclass: i === 2 ? "NORM" : null, labels: i === 2 ? ["NORM", "AFIB"] : ["AFIB"] })),
  familiarity: { score: 12.1, percentile: golden.ptbxl08215_afib.percentile, unfamiliar: false, unfamiliar_above_percentile: 99 },
};
const analysis = (map?: MapPlacement | null) => ({ diagnosis: { status: "ok", statements: [] }, map } as unknown as Analysis);

describe("/see/map", () => {
  it("loading, then the map with its legend counts and honest familiarity numbers", async () => {
    const { container } = ui(<MapRoom />, "learner");
    expect(screen.getByRole("status").textContent).toMatch(/Loading the map/);
    await screen.findByText("Show every group", { exact: false }).catch(() => null);
    await screen.findByRole("button", { name: /^Normal\s*9,105 ECGs/ });
    const text = pageText(container);
    expect(text).toContain("0.639"); // external hospitals
    expect(text).toContain("0.499"); // wander
    expect(text).toContain("72.9%");
    // legend counts are counted on the page from superclass_u8.bin
    const sup = readFileSync(resolve(PUBLIC, "map/superclass_u8.bin"));
    const counts = Array.from({ length: 256 }, (_, k) => sup.filter((v) => v === k).length).filter(Boolean);
    expect(inventedNumbers(text, meta, samples, counts)).toEqual([]);
  });
  it("without WebGL the canvas says what it shows (the lists carry the content)", async () => {
    ui(<MapRoom />);
    expect(await screen.findByRole("application")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("application").textContent).toMatch(/3D map of 21,799 ECGs/));
  });
  it("placing a demo ECG in the browser gives the server's neighbours", async () => {
    ui(<MapRoom />, "clinician");
    fireEvent.click(await screen.findByRole("button", { name: "Atrial fibrillation" }));
    await waitFor(() => expect(screen.getAllByText(/^ECG \d+$/).length).toBe(5), { timeout: 20000 });
    const ids = screen.getAllByText(/^ECG \d+$/).map((e) => Number(e.textContent!.slice(4)));
    expect(ids).toEqual(golden.ptbxl08215_afib.neighbours.slice(0, 5));
    expect(screen.getByTestId("familiarity").textContent).toContain("57th percentile");
  }, 30000);
  it("the legend isolates a group (colour is never the only cue)", async () => {
    ui(<MapRoom />);
    const b = await screen.findByRole("button", { name: /^Normal\s*9,105 ECGs/ });
    fireEvent.click(b);
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });
  it("your last reading, when you come from one", async () => {
    sessionStorage.setItem(LAST_PLACEMENT_KEY, JSON.stringify({ placement, title: "upload" }));
    query = "from=reading";
    ui(<MapRoom />);
    expect(await screen.findByRole("button", { name: "Your last reading" })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/^ECG \d+$/).length).toBe(5));
  });
  it("an error with a retry", async () => {
    failMap = true;
    ui(<MapRoom />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not be loaded/);
  });
  it("Hinglish", async () => {
    ui(<MapRoom />, "me", "hinglish");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Model ka map");
    expect(await screen.findByText(/Yeh ek kamzor signal hai/)).toBeTruthy();
  });
});

describe("Where your ECG lands (in the reading)", () => {
  it("renders nothing for readings without a map", () => {
    const { container } = ui(<WhereYouLand analysis={analysis(null)} title="x" />);
    expect(container.textContent).toBe("");
    const { container: c2 } = ui(<WhereYouLand analysis={analysis(undefined)} title="x" />);
    expect(c2.textContent).toBe("");
  });
  it("Me lens: the five nearest with their main finding linked to the atlas, and the weak-signal note", async () => {
    ui(<WhereYouLand analysis={analysis(placement)} title="x" />);
    expect(screen.getByRole("heading", { name: "Where your ECG lands" })).toBeTruthy();
    const af = screen.getAllByRole("link", { name: "Atrial fibrillation" })[0];
    expect(af.getAttribute("href")).toBe("/learn/afib");
    expect(screen.queryByText("Labels:", { exact: false })).toBeNull();
    expect(await screen.findByText(/It is a weak signal/)).toBeTruthy();
    expect(screen.getByTestId("familiarity").textContent).toContain("57th percentile");
  });
  it("Clinician lens: distances, other labels and the measured AUCs", async () => {
    ui(<WhereYouLand analysis={analysis(placement)} title="x" />, "clinician");
    expect(screen.getByText(/distance 9.00/)).toBeTruthy();
    expect(screen.getByText(/Labels:/)).toBeTruthy();
    expect(await screen.findByText(/external hospitals AUC 0.639/)).toBeTruthy();
  });
  it("the full-map link remembers this placement", () => {
    ui(<WhereYouLand analysis={analysis(placement)} title="my upload" />);
    fireEvent.click(screen.getByRole("link", { name: /Open the full map/ }));
    expect(JSON.parse(sessionStorage.getItem(LAST_PLACEMENT_KEY)!).title).toBe("my upload");
  });
  it("an unfamiliar ECG is said plainly, without alarm", async () => {
    const p = { ...placement, familiarity: { ...placement.familiarity, score: 99, percentile: 100, unfamiliar: true } };
    ui(<WhereYouLand analysis={analysis(p)} title="x" />);
    expect((await screen.findByTestId("familiarity")).textContent).toMatch(/doesn’t look like the ones the model learned from/);
  });
});

describe("invented numbers are caught", () => {
  it("flags a number that is in no source", () => {
    expect(inventedNumbers("AUC 0.777", meta)).toEqual(["0.777"]);
  });
});
