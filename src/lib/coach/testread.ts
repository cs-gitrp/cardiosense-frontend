/** Runs the checks on a drawn scene the way the worker does, for the tests. Scenes are 1600 px wide: patch scale 1. */
import { findPage, glance, readFrame, type Reading } from "./checks";
import { DETAIL_SIDE, printWindows } from "./frames";
import { luma } from "./image";
import { crop, cut, scene, type SceneOptions } from "./testpages";

export function readScene(o: SceneOptions = {}): Reading {
  const full = scene(o), small = cut(full);
  if (Math.max(full.w, full.h) !== DETAIL_SIDE) throw new Error("test scenes are 1600 px on their longer side");
  const win = printWindows(full.w, full.h, findPage(small)?.quad ?? null);
  return readFrame({ small, patches: win.map((p) => crop(full, p.x, p.y, p.side)), patchScale: DETAIL_SIDE, width: full.w, height: full.h, at: 100 }, { glance: glance(luma(small)), at: 0 });
}
