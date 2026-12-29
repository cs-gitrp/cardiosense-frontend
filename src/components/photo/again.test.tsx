import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import answer from "@/lib/cardiosense/fixtures/photo_1avb.json";
import { cropOf, weakLeads, worthAgain, type LeadLevel, type PhotoAnalysis } from "@/lib/cardiosense/photo";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { ReadingView } from "@/components/reading/ReadingView";
import { listOf, weakHead } from "./PhotoAgain";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/read", useSearchParams: () => new URLSearchParams() }));
afterEach(cleanup);

/** The saved answer (V4 is the only lead that hardly came through) with some leads made worse. */
function photo(levels: Record<string, LeadLevel> = {}, kind = "jpeg"): PhotoAnalysis {
  const a = JSON.parse(JSON.stringify(answer)) as PhotoAnalysis;
  a.image.kind = kind;
  for (const [l, level] of Object.entries(levels)) {
    a.image.quality!.leads![l] = { recovered: level === "little" ? 0.3 : level === "not_found" ? 0 : 1, confidence: null, level };
    if (level === "not_found") a.image.leads[l] = { traces: [], boxes: [] };
  }
  return a;
}
const show = (a: PhotoAnalysis, again?: { camera: () => void; file: () => void }) =>
  render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ReadingView analysis={a} title="ecg.jpg" photoSrc="blob:x" photoAgain={again} /></PrefsProvider>);

describe("a photo that only partly came through", () => {
  it("knows which leads are weak, and when that belongs next to the answer", () => {
    expect(weakLeads(photo().image)).toEqual({ little: ["V4"], missing: [] });
    expect(weakLeads(photo({ V4: "full" }).image)).toBeNull();
    expect(worthAgain({ little: ["V4"], missing: [] }, "ok")).toBe(false);
    expect(worthAgain({ little: ["V4"], missing: [] }, "refused")).toBe(true);
    expect(worthAgain({ little: ["V4", "V5"], missing: ["aVR"] }, "caution")).toBe(true);
    expect(worthAgain(null, "refused")).toBe(false);
  });

  it("names a few, counts many", () => {
    expect(listOf(["V1"])).toBe("V1");
    expect(listOf(["V1", "V2", "V3"])).toBe("V1, V2 and V3");
    expect(weakHead({ little: ["V4"], missing: ["aVR"] })).toBe("V4 and aVR didn\u2019t fully come through");
    expect(weakHead({ little: ["V1", "V2", "V3"], missing: ["aVR", "aVL"] })).toBe("5 of 12 leads didn\u2019t fully come through");
  });

  it("cuts the lead's piece out of the picture, turned the way it is shown, and never past its edge", () => {
    const box = [[100, 50], [300, 50], [300, 150], [100, 150]] as [number, number][];
    expect(cropOf([box], { w: 1000, h: 500, turn: 0 })).toEqual({ x: 92, y: 38, w: 216, h: 124 });
    const t = cropOf([box], { w: 1000, h: 500, turn: 90 })!;
    expect(t.w).toBeLessThan(t.h);
    expect(cropOf([[[0, 0], [1000, 0], [1000, 500], [0, 500]]], { w: 1000, h: 500, turn: 0 })).toEqual({ x: 0, y: 0, w: 1000, h: 500 });
    expect(cropOf([], { w: 10, h: 10, turn: 0 })).toBeNull();
  });

  it("one weak lead: by the picture only, with its own crop and both ways to do better", () => {
    const camera = vi.fn(), file = vi.fn();
    show(photo(), { camera, file });
    expect(screen.queryByLabelText("Part of the picture is missing")).toBeNull();
    const g = screen.getByRole("group", { name: "V4 didn\u2019t fully come through" });
    const crop = within(g).getByRole("img", { name: /^Lead V4 in your picture/ });
    expect(crop.querySelector("image")?.getAttribute("href")).toBe("blob:x");
    expect(crop.querySelector("path")?.getAttribute("d")).toMatch(/^M/);
    expect(g.textContent).toContain("49% followed");
    fireEvent.click(within(g).getByRole("button", { name: "Take it again" }));
    fireEvent.click(within(g).getByRole("button", { name: "Use a scan or PDF" }));
    expect([camera.mock.calls.length, file.mock.calls.length]).toEqual([1, 1]);
  });

  it("a quarter of the page missing: said under the answer too", () => {
    show(photo({ V5: "little", aVR: "not_found" }), { camera: vi.fn(), file: vi.fn() });
    const line = screen.getByLabelText("Part of the picture is missing");
    expect(line.textContent).toContain("V4, V5 and aVR didn\u2019t fully come through in this photo.");
    expect(within(line).getByRole("link", { name: "See what it missed" }).getAttribute("href")).toBe("#photo-again");
    expect(document.getElementById("photo-again")!.textContent).toContain("aVR wasn\u2019t found on the page");
  });

  it("a PDF asks for a clearer file first, and a saved reading has nothing to press", () => {
    show(photo({}, "pdf"), { camera: vi.fn(), file: vi.fn() });
    const b = within(screen.getByRole("group", { name: /V4/ })).getAllByRole("button").map((x) => x.textContent!.trim());
    expect(b).toEqual(["Choose a clearer file", "Photograph the printout"]);
    cleanup();
    show(photo());
    expect(within(screen.getByRole("group", { name: /V4/ })).queryAllByRole("button")).toEqual([]);
  });

  it("a photo that can't be read gets advice about the picture, not about electrodes", () => {
    const a = photo();
    a.diagnosis = { ...a.diagnosis, status: "refused", reason: "The recording quality is too poor to read.", statements: [] };
    a.quality.problems = { V1: ["very noisy"] };
    show(a);
    expect(document.body.textContent).toContain("Too little of the picture could be followed");
    expect(document.body.textContent).toMatch(/Rough in V1: blur, a shadow or a fold/);
    expect(document.body.textContent).not.toMatch(/electrode contact|Lie still/);
  });

  it("an unusual set of leads is said once, in plain words", () => {
    show(photo());
    expect(document.body.textContent).toContain("each finding below gets a probability and no verdict");
    expect(document.body.textContent).toContain("Read from 12 of 12 leads, an unusual set. Take these results with extra care.");
    expect(document.body.textContent).not.toMatch(/not evaluated|not calibrated|never set/);
  });

  it("everything traced: nothing is said", () => {
    show(photo({ V4: "full" }));
    expect(document.getElementById("photo-again")).toBeNull();
  });
});
