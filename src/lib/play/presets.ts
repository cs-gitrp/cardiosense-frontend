import { DEFAULTS, type PlayParams } from "./generator";

export type PresetId = "normal" | "firstDegree" | "wideQrs" | "longQt" | "afLike";

/** Starting points, each a textbook example drawn by the generator (not a real patient). The finding each one is
 * meant to show is the one the page suggests watching. */
export const PRESETS: Record<PresetId, { params: PlayParams; watch: string }> = {
  normal: { params: DEFAULTS, watch: "NORM" },
  firstDegree: { params: { ...DEFAULTS, pr: 260 }, watch: "1AVB" },
  wideQrs: { params: { ...DEFAULTS, qrs: 160, bundle: "right" }, watch: "CRBBB" },
  longQt: { params: { ...DEFAULTS, qt: 500 }, watch: "LNGQT" },
  afLike: { params: { ...DEFAULTS, hr: 90, qt: 350, rhythm: "af" }, watch: "AFIB" },
};

export const PRESET_ORDER: PresetId[] = ["normal", "firstDegree", "wideQrs", "longQt", "afLike"];

/** The preset these settings match exactly, if any. */
export function presetOf(p: PlayParams): PresetId | null {
  for (const id of PRESET_ORDER) {
    const q = PRESETS[id].params;
    if ((Object.keys(q) as (keyof PlayParams)[]).every((k) => q[k] === p[k])) return id;
  }
  return null;
}
