/**
 * Showing a cited reading field on the page: the exact row when it is on screen (a measurement, a finding), else the
 * panel that holds it. Elements opt in with `data-guide-field="measurements.qrs_ms"` or `data-guide-panel="calls"`.
 */
const PANELS: [RegExp, string][] = [
  [/^measurements\./, "measurements"],
  [/^diagnosis\.statements/, "calls"],
  [/^criteria/, "criteria"],
  [/^quality/, "quality"],
  [/^(tapped|display)/, "trace"],
  [/^(diagnosis|summary|routing)/, "status"],
];

/** The measurement table's row keys, by the API field they show. */
export const MEASURE_FIELD: Record<string, string> = {
  hr: "measurements.heart_rate_bpm",
  pr: "measurements.pr_ms",
  qrs: "measurements.qrs_ms",
  qt: "measurements.qt_ms",
  qtcb: "measurements.qtc_bazett_ms",
  qtcf: "measurements.qtc_fridericia_ms",
  axis: "measurements.qrs_axis_deg",
};

const visible = (el: Element | null): el is HTMLElement =>
  !!el && (el as HTMLElement).getClientRects().length > 0 && !(el as HTMLElement).closest("[hidden]");

export function findField(field: string, root: ParentNode = document): HTMLElement | null {
  const exact = root.querySelector(`[data-guide-field="${CSS.escape(field)}"]`);
  if (visible(exact)) return exact;
  const panel = PANELS.find(([re]) => re.test(field))?.[1];
  const box = panel ? root.querySelector(`[data-guide-panel="${panel}"]`) : null;
  return visible(box) ? box : null;
}

const FLASH = ["ring-2", "ring-heart", "ring-offset-4", "ring-offset-bg", "rounded-[10px]"];

/** Scroll to the cited field and outline it for a moment. False when the page has no such place. */
export function showField(field: string, root: ParentNode = document): boolean {
  const el = findField(field, root);
  if (!el) return false;
  const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "center" });
  el.classList.add(...FLASH);
  el.setAttribute("data-guide-flash", "");
  window.setTimeout(() => {
    el.classList.remove(...FLASH);
    el.removeAttribute("data-guide-flash");
  }, 2400);
  return true;
}
