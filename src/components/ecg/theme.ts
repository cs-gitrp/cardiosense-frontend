/**
 * Canvas colours come from CSS custom properties on the viewer root, so the
 * light and dark papers are designed in CSS (EcgViewer.module.css) and the
 * canvas simply follows them.
 */

export interface EcgColors {
  desk: string;
  paper: string;
  paperEdge: string;
  gridMinor: string;
  gridMajor: string;
  trace: string;
  label: string;
  labelBacking: string;
  muted: string;
  /** "r g b" triplet; alpha comes from the attribution value. */
  heat: string;
  crosshair: string;
  caliper: string;
  caliperText: string;
  font: string;
}

const VARS: Record<keyof EcgColors, string> = {
  desk: "--ecg-desk",
  paper: "--ecg-paper",
  paperEdge: "--ecg-paper-edge",
  gridMinor: "--ecg-grid-minor",
  gridMajor: "--ecg-grid-major",
  trace: "--ecg-trace",
  label: "--ecg-label",
  labelBacking: "--ecg-label-backing",
  muted: "--ecg-ink-muted",
  heat: "--ecg-heat",
  crosshair: "--ecg-crosshair",
  caliper: "--ecg-caliper",
  caliperText: "--ecg-caliper-text",
  font: "--ecg-canvas-font",
};

/** Fallback (light paper) used when CSS is not available, e.g. in tests. */
export const FALLBACK_COLORS: EcgColors = {
  desk: "#f4efed",
  paper: "#fff7f5",
  paperEdge: "rgba(120, 40, 50, 0.18)",
  gridMinor: "rgba(232, 74, 95, 0.2)",
  gridMajor: "rgba(214, 40, 66, 0.5)",
  trace: "#151214",
  label: "#3a171d",
  labelBacking: "rgba(255, 247, 245, 0.86)",
  muted: "rgba(110, 52, 62, 0.72)",
  heat: "245 158 11",
  crosshair: "rgba(29, 78, 216, 0.6)",
  caliper: "#1d4ed8",
  caliperText: "#ffffff",
  font: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

export function readColors(el: Element | null): EcgColors {
  if (!el || typeof getComputedStyle !== "function") return { ...FALLBACK_COLORS };
  const cs = getComputedStyle(el);
  const out = { ...FALLBACK_COLORS };
  (Object.keys(VARS) as (keyof EcgColors)[]).forEach((k) => {
    const v = cs.getPropertyValue(VARS[k]).trim();
    if (v) out[k] = v;
  });
  return out;
}
