import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import answer from "@/lib/cardiosense/fixtures/photo_1avb.json";
import { apiErrorFrom } from "@/lib/cardiosense/client";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/read",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/cardiosense/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/client")>()),
  getSamples: vi.fn(async () => []),
}));
const readPhoto = vi.fn();
vi.mock("@/lib/cardiosense/photo", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/photo")>()),
  readPhoto: (...a: unknown[]) => readPhoto(...a),
}));

// the camera coach stands in for the camera: it hands over one photo and the layout it was sure of
vi.mock("@/components/coach", () => ({
  CameraCoach: ({ onPhoto, onClose }: { onPhoto: (f: File, r: { layout: string }) => void; onClose: () => void }) => (
    <div data-testid="fake-coach">
      <button type="button" onClick={() => onPhoto(new File(["x"], "camera.jpg", { type: "image/jpeg" }), { layout: "3x4" })}>Use this photo</button>
      <button type="button" onClick={onClose}>Close</button>
    </div>
  ),
}));

import ReadFlow from "./ReadFlow";

afterEach(() => { cleanup(); readPhoto.mockReset(); });

describe("/read with a photo", () => {
  it("shows honest steps, then a layout refusal; the picked layout reads the same photo again", async () => {
    let finish: (v: unknown) => void = () => {};
    readPhoto
      .mockImplementationOnce((_f: File, o: { onUpload?: (x: number | null) => void }) => new Promise((_, reject) => {
        o.onUpload?.(0.5);
        finish = () => reject(apiErrorFrom(422, { error: "layout?", code: "layout_unknown", layouts: ["3x4", "6x2", "12x1"] }));
      }))
      .mockImplementationOnce(async () => JSON.parse(JSON.stringify(answer)));
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ReadFlow /></PrefsProvider>);
    const file = new File(["x"], "ecg.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Read this photo" }));
    expect(await screen.findByText("Uploading, 50%")).toBeTruthy();
    expect(screen.getByText("Tracing the leads")).toBeTruthy();
    expect(screen.getByText(/This can take up to a minute/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    finish(null);
    fireEvent.click(await screen.findByRole("radio", { name: /12x1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Read with this layout" }));
    await screen.findByRole("heading", { name: "Your photo, as we traced it" });
    expect(readPhoto).toHaveBeenCalledTimes(2);
    expect(readPhoto.mock.calls[0][1].layout).toBeNull();
    expect(readPhoto.mock.calls[1][0]).toBe(file);
    expect(readPhoto.mock.calls[1][1].layout).toBe("12x1");
    expect(screen.getByText("Your photo (read in memory, not kept)")).toBeTruthy();
  });

  it("photograph a printout: the coach opens where the paper was, and its photo is read with the layout it was sure of", async () => {
    readPhoto.mockImplementationOnce(async () => JSON.parse(JSON.stringify(answer)));
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ReadFlow /></PrefsProvider>);
    fireEvent.click(screen.getByRole("button", { name: /Photograph a printout/ }));
    expect(await screen.findByTestId("fake-coach")).toBeTruthy();
    expect(screen.queryByText(/Drop it on the paper/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(await screen.findByText(/Drop it on the paper/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Photograph a printout/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Use this photo" }));
    await screen.findByRole("heading", { name: "Your photo, as we traced it" });
    expect(readPhoto.mock.calls[0][0].name).toBe("camera.jpg");
    expect(readPhoto.mock.calls[0][1].layout).toBe("3x4");
  });

  it("take it again: the camera opens at once and whose heart it is isn't asked twice", async () => {
    readPhoto.mockImplementation(async () => JSON.parse(JSON.stringify(answer)));
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ReadFlow /></PrefsProvider>);
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] } });
    const go = await screen.findByRole("button", { name: "Read this photo" });
    fireEvent.change(screen.getByLabelText(/Age/), { target: { value: "61" } });
    fireEvent.click(go);
    fireEvent.click(await screen.findByRole("button", { name: "Take it again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use this photo" }));
    await screen.findByRole("heading", { name: "Your photo, as we traced it" });
    expect(readPhoto.mock.calls.map((c) => [c[0].name, c[1].age])).toEqual([["a.jpg", 61], ["camera.jpg", 61]]);
    // the other way back: the file picker, still knowing who it is for
    fireEvent.click(screen.getByRole("button", { name: "Use a scan or PDF" }));
    expect(await screen.findByText(/Drop it on the paper/)).toBeTruthy();
    expect(screen.queryByTestId("fake-coach")).toBeNull();
    // an ordinary "read another" starts clean
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["x"], "b.jpg", { type: "image/jpeg" })] } });
    expect((screen.getByLabelText(/Age/) as HTMLInputElement).value).toBe("61");
    fireEvent.click(await screen.findByRole("button", { name: "Read this photo" }));
    fireEvent.click(await screen.findByRole("button", { name: /Read another|another ECG/i }));
    fireEvent.change(await screen.findByLabelText("Choose ECG files"), { target: { files: [new File(["x"], "c.jpg", { type: "image/jpeg" })] } });
    expect((screen.getByLabelText(/Age/) as HTMLInputElement).value).toBe("");
  });

  it("cancel goes back without an error", async () => {
    readPhoto.mockImplementationOnce((_f: File, o: { signal: AbortSignal }) => new Promise((_, reject) => {
      o.signal.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")));
    }));
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ReadFlow /></PrefsProvider>);
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["x"], "a.jpg")] } });
    fireEvent.click(await screen.findByRole("button", { name: "Read this photo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Tracing the leads")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
