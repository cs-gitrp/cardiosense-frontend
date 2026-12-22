import type { CameraProblem } from "@/lib/coach/camera";

export const PROBLEMS: Record<CameraProblem, { title: string; say: string; retry: boolean }> = {
  denied: { title: "The camera is blocked", say: "This site isn't allowed to use your camera. You can allow it in your browser's address bar or settings and try again, or choose a photo instead.", retry: true },
  none: { title: "No camera found", say: "This device doesn't seem to have a camera we can use. Choose a photo instead, or open this page on your phone.", retry: true },
  busy: { title: "The camera is in use", say: "Another app or tab is using the camera. Close it and try again, or choose a photo instead.", retry: true },
  insecure: { title: "The camera needs a secure page", say: "Browsers only allow the camera on a secure (https) address. Choose a photo instead.", retry: false },
  unsupported: { title: "This browser can't open the camera here", say: "Choose a photo instead, or open this page in an up-to-date Chrome, Edge, Firefox or Safari.", retry: false },
  lost: { title: "The camera stopped", say: "The camera was disconnected or taken back by the device. Try again, or choose a photo instead.", retry: true },
  failed: { title: "The camera didn't start", say: "Something went wrong while opening the camera. Try again, or choose a photo instead.", retry: true },
};

export const TIPS = [
  "Lay the page flat on a plain, dark surface.",
  "Stand so that light falls evenly on it, without your shadow or a lamp's reflection.",
  "Hold the phone straight above the page, with all four edges just inside the picture.",
  "Keep the writing upright, and wait for the picture to be sharp.",
] as const;

export function Tips() {
  return (
    <div>
      <h3 className="text-sm font-semibold text-ink">For a photo that can be read</h3>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-ink-2">{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
