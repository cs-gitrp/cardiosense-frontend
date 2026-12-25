/** Made-up readings for the tests: every check perfect unless told otherwise. */
import { TILES_X, TILES_Y, type CheckName, type Reading } from "./checks";
import type { Quad } from "./image";
import { LEADS } from "./layouts";
import type { CoachBundle, ModelReading } from "./score";

const NAMES: CheckName[] = ["page", "whole", "upright", "near", "level", "steady", "light", "shadow", "glare", "sharp"];
const full: Quad = [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]];
export function reading(scores: Partial<Record<CheckName, number>> = {}, o: Partial<Reading> = {}): Reading {
  return {
    at: 1000, width: 1920, height: 1080, page: { quad: full, fit: 1, cut: [false, false, false, false] },
    grid: { angle: 0, coherence: 0.5, spacing: 24, regularity: 0.7, balance: 0.8, fifth: 0.3 }, pxPerMm: 5.8,
    light: { level: 200, evenness: 0.9, glare: 0, tiles: new Uint8Array(TILES_X * TILES_Y) },
    checks: Object.fromEntries(NAMES.map((n) => [n, { value: 1, score: scores[n] ?? 1, ok: (scores[n] ?? 1) >= 0.5 }])) as Reading["checks"],
    glance: { cols: new Float32Array(1), rows: new Float32Array(1), w: 1, h: 1 }, ...o,
  };
}
export const bundle: CoachBundle = { name: "test", model: { file: "coach.onnx", sha256: "", bytes: 1, int8: true }, inputs: ["frame"], layouts: ["3x4", "6x2", "12x1", "6x1_limb", "6x1_chest", "none"], turns: [0, 90, 180, 270], threshold_db: 6, usable_db: 6, score_ships: true, layout_ships: true };
export const model = (o: Partial<ModelReading> = {}): ModelReading => ({ at: 1000, layout: "3x4", sure: 0.95, turn: 0, turnSure: 0.95, block: full, leadDb: Object.fromEntries(LEADS.map((l) => [l, 9])), pageDb: 9, ms: 20, ...o });
