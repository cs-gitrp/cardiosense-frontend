/** Colours of the map's five PTB-XL superclasses, light and dark steps of one categorical palette (dataviz
 * reference palette; checked with its validator). Five hues cannot all be told apart by colour alone, so the legend
 * also isolates each group and the page has a table of counts: colour is never the only cue. */
export const SUPERCLASS_COLOURS: Record<string, { light: string; dark: string }> = {
  NORM: { light: "#00b894", dark: "#00a888" },
  MI: { light: "#6a4ce2", dark: "#9887ef" },
  STTC: { light: "#f47230", dark: "#e76624" },
  CD: { light: "#257de0", dark: "#338ced" },
  HYP: { light: "#ee7fac", dark: "#e24d8b" },
};
export const NONE_COLOUR = { light: "#a8968c", dark: "#7a675e" };
export const YOU_COLOUR = { light: "#cf4430", dark: "#ff6a4a" };

export function colourFor(superclass: string | null | undefined, theme: "light" | "dark"): string {
  return (superclass && SUPERCLASS_COLOURS[superclass]?.[theme]) || NONE_COLOUR[theme];
}
