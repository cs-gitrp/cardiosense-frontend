import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraError, openCamera, photoName, problemOf, setTorch, stopCamera, supportProblem, takeStill } from "./camera";

const track = (o: object = {}) => ({ stop: vi.fn(), applyConstraints: vi.fn(() => Promise.resolve()), getCapabilities: () => ({}), readyState: "live", ...o });
const streamOf = (...t: object[]) => ({ getTracks: () => t, getVideoTracks: () => t }) as unknown as MediaStream;
afterEach(() => vi.unstubAllGlobals());

describe("why the camera may not open", () => {
  it.each([["NotAllowedError", "denied"], ["SecurityError", "denied"], ["NotFoundError", "none"], ["OverconstrainedError", "none"], ["NotReadableError", "busy"], ["AbortError", "busy"], ["TypeError", "failed"]])("%s -> %s", (name, p) => {
    expect(problemOf({ name })).toBe(p);
  });
  it("http is named as the reason, not a missing feature", () => {
    expect(supportProblem({ isSecureContext: false, navigator: {} })).toBe("insecure");
    expect(supportProblem({ isSecureContext: true, navigator: {} })).toBe("unsupported");
    expect(supportProblem({ isSecureContext: true, navigator: { mediaDevices: { getUserMedia: () => {} } } as never, createImageBitmap: () => {} })).toBeNull();
  });
});

describe("the stream", () => {
  it("a stream without video is closed at once", async () => {
    const mic = track(), s = { getTracks: () => [mic], getVideoTracks: () => [] } as unknown as MediaStream;
    await expect(openCamera({ getUserMedia: async () => s } as unknown as MediaDevices)).rejects.toBeInstanceOf(CameraError);
    expect(mic.stop).toHaveBeenCalled();
  });
  it("stops every track", () => { const a = track(), b = track(); stopCamera(streamOf(a, b)); expect(a.stop).toHaveBeenCalled(); expect(b.stop).toHaveBeenCalled(); stopCamera(null); });
  it("reports the light as it really is when the phone refuses", async () => {
    expect(await setTorch(streamOf(track()), true)).toBe(true);
    expect(await setTorch(streamOf(track({ applyConstraints: () => Promise.reject(new Error("no")) })), true)).toBe(false);
  });
});

describe("the still photo", () => {
  it("none without ImageCapture, none when it fails or hangs", async () => {
    expect(await takeStill(streamOf(track()))).toBeNull();
    vi.stubGlobal("ImageCapture", class { takePhoto() { return Promise.reject(new Error("x")); } });
    expect(await takeStill(streamOf(track()))).toBeNull();
    vi.stubGlobal("ImageCapture", class { takePhoto() { return new Promise(() => {}); } });
    expect(await takeStill(streamOf(track()), 20)).toBeNull();
  });
  it("names the file by the second it was taken", () => { expect(photoName(new Date(2026, 11, 19, 9, 5, 3))).toBe("ecg-photo-20261219-090503.jpg"); });
});
