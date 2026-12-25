/** Which lead sits where on each layout the coach knows, and the cells they take on the picture. */
import { homography, project, type Pt, type Quad } from "./image";

export const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
export type Lead = (typeof LEADS)[number];

/** The model's classes, in its output order (cardiosense_ml/vision/coach/layouts.py CLASSES). */
export const CLASSES = ["3x4", "6x2", "12x1", "6x1_limb", "6x1_chest", "none"] as const;
export type CoachLayout = (typeof CLASSES)[number];
export type PageLayout = Exclude<CoachLayout, "none">;

const LIMB: Lead[] = ["I", "II", "III", "aVR", "aVL", "aVF"], CHEST: Lead[] = ["V1", "V2", "V3", "V4", "V5", "V6"];
/** Rows of lead names. */
export const BLOCKS: Record<PageLayout, Lead[][]> = {
  "3x4": [["I", "aVR", "V1", "V4"], ["II", "aVL", "V2", "V5"], ["III", "aVF", "V3", "V6"]],
  "6x2": LIMB.map((l, i) => [l, CHEST[i]]),
  "12x1": [...LIMB, ...CHEST].map((l) => [l]),
  "6x1_limb": LIMB.map((l) => [l]),
  "6x1_chest": CHEST.map((l) => [l]),
};

export function leadsOf(layout: CoachLayout | null): Lead[] {
  if (!layout || layout === "none") return [];
  const have = new Set(BLOCKS[layout].flat());
  return LEADS.filter((l) => have.has(l));
}

export interface Cell { lead: Lead; quad: Quad }

/**
 * Each lead's cell inside the 12-lead block. `block` holds the page's own top left, top right, bottom right and
 * bottom left corners, so a sideways page gives sideways cells.
 */
export function leadCells(layout: CoachLayout, block: Quad): Cell[] {
  if (layout === "none") return [];
  const rows = BLOCKS[layout], R = rows.length, C = rows[0].length;
  const h = homography([[0, 0], [1, 0], [1, 1], [0, 1]], block);
  if (!h) return [];
  const at = (c: number, r: number): Pt => project(h, [c / C, r / R]);
  return rows.flatMap((row, r) => row.map((lead, c) => ({ lead, quad: [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)] as Quad })));
}

/** "V1, V2 and V3"; long lists are counted instead. */
export function nameLeads(l: readonly string[]): string {
  if (l.length > 4) return `${l.length} leads`;
  if (l.length < 2) return l[0] ?? "";
  return `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`;
}
