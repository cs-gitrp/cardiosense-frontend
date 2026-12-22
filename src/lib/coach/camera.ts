/** Opening, lighting and closing the camera, and the reasons it may not open. */

export type CameraProblem = "unsupported" | "insecure" | "denied" | "none" | "busy" | "lost" | "failed";

export class CameraError extends Error {
  constructor(readonly problem: CameraProblem, message = problem as string) { super(message); }
}

/** Why a camera could not open, from the browser's error. */
export function problemOf(e: unknown): CameraProblem {
  if (e instanceof CameraError) return e.problem;
  switch ((e as { name?: string } | null)?.name) {
    case "NotAllowedError": case "PermissionDeniedError": case "SecurityError": return "denied";
    case "NotFoundError": case "DevicesNotFoundError": case "OverconstrainedError": return "none";
    case "NotReadableError": case "TrackStartError": case "AbortError": return "busy";
    default: return "failed";
  }
}

/** What can be said before asking for the camera at all. */
export function supportProblem(w: { isSecureContext?: boolean; navigator?: Partial<Navigator>; Worker?: unknown; createImageBitmap?: unknown } = window): CameraProblem | null {
  // browsers hide mediaDevices on http pages: say the true reason, not "unsupported"
  if (w.isSecureContext === false) return "insecure";
  if (typeof w.navigator?.mediaDevices?.getUserMedia !== "function" || typeof w.createImageBitmap !== "function") return "unsupported";
  return null;
}

/** The back camera, as sharp as it offers: an A4 page needs about 6 px per mm for its thinnest lines. */
export const WANTED: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1440 }, frameRate: { ideal: 30, max: 30 } },
};

export async function openCamera(media: MediaDevices = navigator.mediaDevices): Promise<MediaStream> {
  const s = await media.getUserMedia(WANTED);
  const t = s.getVideoTracks()[0];
  if (!t) { stopCamera(s); throw new CameraError("none"); }
  const caps = capabilities(t);
  if (caps.focusMode?.includes("continuous")) t.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => { /* keeps its own focus */ });
  return s;
}

export function stopCamera(s: MediaStream | null): void {
  s?.getTracks().forEach((t) => t.stop());
}

interface PhoneCapabilities extends MediaTrackCapabilities { torch?: boolean; focusMode?: string[] }
export function capabilities(t: MediaStreamTrack): PhoneCapabilities {
  try { return (t.getCapabilities?.() ?? {}) as PhoneCapabilities; } catch { return {}; }
}

export const hasTorch = (s: MediaStream): boolean => { const t = s.getVideoTracks()[0]; return !!t && capabilities(t).torch === true; };

export async function setTorch(s: MediaStream, on: boolean): Promise<boolean> {
  const t = s.getVideoTracks()[0];
  try { await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); return on; } catch { return !on; }
}

// ── the photo ────────────────────────────────────────────────────

interface ImageCaptureLike { takePhoto(): Promise<Blob> }

/** The phone's own still photo (often sharper than its video), or null when it has none or takes too long. */
export async function takeStill(s: MediaStream, timeoutMs = 2500): Promise<Blob | null> {
  const IC = (globalThis as { ImageCapture?: new (t: MediaStreamTrack) => ImageCaptureLike }).ImageCapture;
  const t = s.getVideoTracks()[0];
  if (!IC || !t || t.readyState !== "live") return null;
  try {
    return await Promise.race([new IC(t).takePhoto(), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
  } catch { return null; }
}

export function photoName(d = new Date(), ext = "jpg"): string {
  const p = (n: number, k = 2) => String(n).padStart(k, "0");
  return `ecg-photo-${p(d.getFullYear(), 4)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}
