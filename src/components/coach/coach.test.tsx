import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Reading } from "@/lib/coach/checks";
import type { CameraProblem } from "@/lib/coach/camera";
import type { ModelState } from "@/lib/coach/engine";
import { bundle, model, reading } from "@/lib/coach/testreading";
import { CameraCoach } from "./CameraCoach";
import type { CoachDeps } from "./useCoach";

// jsdom plays no video: give every <video> a running picture
beforeEach(() => {
  Object.defineProperties(HTMLVideoElement.prototype, { videoWidth: { configurable: true, get: () => 1920 }, videoHeight: { configurable: true, get: () => 1080 }, readyState: { configurable: true, get: () => 4 } });
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: () => Promise.resolve() });
  Object.defineProperty(HTMLMediaElement.prototype, "srcObject", { configurable: true, writable: true, value: null });
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function rig(o: { view?: () => Reading; still?: Blob | null; photo?: Reading; problem?: CameraProblem; fail?: () => unknown; modelState?: ModelState } = {}) {
  const ended: (() => void)[] = [];
  const t = { stop: vi.fn(), readyState: "live", getCapabilities: () => ({ torch: true }), applyConstraints: vi.fn(() => Promise.resolve()), addEventListener: (_: string, f: () => void) => ended.push(f) };
  const stream = { getTracks: () => [t], getVideoTracks: () => [t] } as unknown as MediaStream;
  const bmp = () => Promise.resolve({ close: vi.fn(), width: 1920, height: 1080 } as unknown as ImageBitmap);
  const deps: CoachDeps = {
    support: () => o.problem ?? null,
    open: vi.fn(async () => { const e = o.fail?.(); if (e) throw e; return stream; }),
    checker: () => ({ read: async (_im, at, still) => ({ reading: { ...((still && o.photo) || (o.view ?? reading)()), at }, ms: 3 }), dispose: vi.fn() }),
    model: () => ({ state: o.modelState ?? { status: "absent", reason: "test" }, onState: () => {}, read: async (_im, at) => (o.modelState?.status === "ready" ? model({ at }) : null), dispose: vi.fn() }),
    still: async () => o.still ?? null, grab: bmp, encode: async () => new Blob(["frame"], { type: "image/jpeg" }), decode: bmp,
  };
  return { deps, t, ended, stream };
}
const phase = () => screen.getByTestId("camera-coach").dataset.phase;
const live = () => waitFor(() => expect(phase()).toBe("live"));

describe("taking a photo", () => {
  it("takes it by itself once the view is good, then waits for a yes before handing it over", async () => {
    const r = rig(), onPhoto = vi.fn();
    render(<CameraCoach onPhoto={onPhoto} deps={r.deps} sound={false} />);
    await waitFor(() => expect(phase()).toBe("review"), { timeout: 5000 });
    expect(r.t.stop).toHaveBeenCalled();          // the camera is off while the person decides
    expect(onPhoto).not.toHaveBeenCalled();
    expect(screen.getByText(/No problems found/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use this photo" }));
    const [file, report] = onPhoto.mock.calls[0];
    expect(file).toBeInstanceOf(File);
    expect(file.name).toMatch(/^ecg-photo-\d{8}-\d{6}\.jpg$/);
    expect(report).toMatchObject({ how: "auto", source: "video", passed: true });
  });
  it("never takes a bad one by itself; by hand it is allowed, with the warning on the report", async () => {
    const r = rig({ view: () => reading({ sharp: 0.1 }) }), onPhoto = vi.fn();
    render(<CameraCoach onPhoto={onPhoto} deps={r.deps} sound={false} />);
    await waitFor(() => expect(screen.getByTestId("coach-hint").textContent).toMatch(/Blurry/));
    await new Promise((f) => setTimeout(f, 1000));
    expect(phase()).toBe("live");
    fireEvent.click(screen.getByRole("button", { name: "Take the photo now" }));
    await waitFor(() => expect(phase()).toBe("review"));
    expect(screen.getByTestId("coach-warnings").textContent).toContain("The photo is blurry.");
    fireEvent.click(screen.getByRole("button", { name: "Use this photo" }));
    expect(onPhoto.mock.calls[0][1]).toMatchObject({ how: "manual", passed: false, warnings: [{ code: "sharp" }] });
  });
  it("automatic capture can be switched off", async () => {
    const r = rig();
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} sound={false} autoCapture={false} />);
    await live();
    await new Promise((f) => setTimeout(f, 1200));
    expect(phase()).toBe("live");
  });
  it("keeps the phone's own still when it is larger and no worse, the video frame otherwise", async () => {
    const big = { ...reading(), width: 4000, height: 3000 };
    for (const [photo, source] of [[big, "photo"], [{ ...reading({ sharp: 0.1 }), width: 4000, height: 3000 }, "video"], [reading(), "video"]] as const) {
      const onPhoto = vi.fn(), r = rig({ still: new Blob(["s"], { type: "image/jpeg" }) });
      let n = 0;
      const base = r.deps.checker();
      r.deps.checker = () => ({ ...base, read: async (im, at, still) => (still ? { reading: n++ ? photo : reading(), ms: 1 } : base.read(im, at)) });
      render(<CameraCoach onPhoto={onPhoto} deps={r.deps} sound={false} />);
      await waitFor(() => expect(phase()).toBe("review"), { timeout: 5000 });
      fireEvent.click(screen.getByRole("button", { name: "Use this photo" }));
      expect(onPhoto.mock.calls[0][1].source).toBe(source);
      cleanup();
    }
  }, 20_000);
  it("retaking opens the camera again", async () => {
    const r = rig();
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} sound={false} />);
    await waitFor(() => expect(phase()).toBe("review"), { timeout: 5000 });
    fireEvent.click(screen.getByRole("button", { name: /Take another/ }));
    await live();
    expect(r.deps.open).toHaveBeenCalledTimes(2);
  });
  it("a photo that cannot be saved is said once and not retried in a loop", async () => {
    const r = rig();
    r.deps.encode = vi.fn(() => Promise.reject(new Error("disk")));
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} sound={false} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/couldn't be saved/), { timeout: 5000 });
    await new Promise((f) => setTimeout(f, 1200));
    expect(r.deps.encode).toHaveBeenCalledTimes(1);
  });
});

describe("when the camera is not there", () => {
  it.each(["insecure", "unsupported"] as const)("%s: says why, offers a photo and tips, no retry", async (problem) => {
    const r = rig({ problem });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await waitFor(() => expect(phase()).toBe("problem"));
    expect(r.deps.open).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Choose a photo/ })).toBeTruthy();
    expect(screen.getByText(/For a photo that can be read/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Try the camera again/ })).toBeNull();
  });
  it.each([["NotAllowedError", /blocked/], ["NotFoundError", /No camera/], ["NotReadableError", /in use/], ["Odd", /didn't start/]])("%s", async (name, title) => {
    const r = rig({ fail: () => Object.assign(new Error("x"), { name }) });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(title));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
    expect(screen.getByRole("button", { name: /Try the camera again/ })).toBeTruthy();
  });
  it("a camera that disappears is said so", async () => {
    const r = rig({ view: () => reading({ near: 0.1 }) });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await live();
    act(() => r.ended.forEach((f) => f()));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toMatch(/stopped/);
  });
});

describe("letting go of the camera", () => {
  const hide = (v: "hidden" | "visible") => { Object.defineProperty(document, "visibilityState", { configurable: true, value: v }); act(() => { document.dispatchEvent(new Event("visibilitychange")); }); };
  afterEach(() => hide("visible"));
  it("when the page is hidden, and comes back on request", async () => {
    const r = rig({ view: () => reading({ near: 0.1 }) });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await live();
    hide("hidden");
    expect(phase()).toBe("paused");
    expect(r.t.stop).toHaveBeenCalled();
    hide("visible");
    fireEvent.click(screen.getByRole("button", { name: /Turn it back on/ }));
    await live();
  });
  it("when the component goes away, even while the browser is still asking", async () => {
    const r = rig({ view: () => reading({ near: 0.1 }) });
    let give: (s: MediaStream) => void = () => {};
    r.deps.open = () => new Promise((f) => { give = f; });
    const { unmount } = render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    unmount();
    await act(async () => give(r.stream));
    expect(r.t.stop).toHaveBeenCalled();
  });
});

describe("choosing a file instead", () => {
  const choose = (f: File) => fireEvent.change(screen.getByTestId("coach-file"), { target: { files: [f] } });
  it("checks a photo, passes a PDF on unchecked, refuses what the reader does not take", async () => {
    const r = rig({ problem: "unsupported", photo: reading({ light: 0.1 }) }), onPhoto = vi.fn();
    render(<CameraCoach onPhoto={onPhoto} deps={r.deps} />);
    await waitFor(() => expect(phase()).toBe("problem"));
    choose(new File(["x"], "notes.txt"));
    expect(screen.getByRole("alert").textContent).toMatch(/PDF/);
    choose(new File(["x"], "ecg.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(phase()).toBe("review"));
    expect(screen.getByTestId("coach-warnings").textContent).toContain("dark");
    choose(new File(["x"], "ecg.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(screen.getByText(/can't check this kind of file/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Use this photo" }));
    expect(onPhoto.mock.calls[0][0].name).toBe("ecg.pdf");
    expect(onPhoto.mock.calls[0][1]).toMatchObject({ how: "chosen", source: "file", checked: false });
  });
  it("a picture this browser cannot open still goes through", async () => {
    const r = rig({ problem: "none" });
    r.deps.decode = () => Promise.reject(new Error("heic"));
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    choose(new File(["x"], "ecg.heic"));
    await waitFor(() => expect(phase()).toBe("review"));
    expect(screen.getByText(/can't check this kind of file/)).toBeTruthy();
  });
});

describe("with the model", () => {
  it("shows the layout only when it passed its tests, and never a number for this photo", async () => {
    const r = rig({ view: () => reading({ near: 0.1 }), modelState: { status: "ready", bundle } });
    const { unmount } = render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} lens="clinician" />);
    await waitFor(() => expect(screen.getByTestId("coach-layout").textContent).toContain("3x4"));
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByTestId("camera-coach").textContent).not.toMatch(/\bdB\b/);
    const shy = rig({ view: () => reading({ near: 0.1 }), modelState: { status: "ready", bundle: { ...bundle, layout_ships: false } } });
    unmount();
    render(<CameraCoach onPhoto={vi.fn()} deps={shy.deps} lens="clinician" />);
    await live();
    expect(screen.queryByTestId("coach-layout")).toBeNull();
  });
  it("says what it is fetching, and the camera works meanwhile", async () => {
    const r = rig({ modelState: { status: "loading", bytes: 8_300_000 } });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await live();
    expect(screen.getByText(/Fetching the learned photo check \(8\.3 MB, once\); the camera's own checks work meanwhile\./)).toBeTruthy();
  });
  it("turns the light on", async () => {
    const r = rig({ view: () => reading({ light: 0.1 }) });
    render(<CameraCoach onPhoto={vi.fn()} deps={r.deps} />);
    await live();
    fireEvent.click(screen.getByRole("button", { name: /Light on/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Light off/ }).getAttribute("aria-pressed")).toBe("true"));
  });
});
