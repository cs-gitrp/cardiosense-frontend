/**
 * Axis agreement on the API's demo readings, run only when SEE_DEMOS_DIR points at a folder of saved
 * `/v1/samples/{name}/analyze` responses (they are ~400 kB each, so they are not kept in the repo).
 *   SEE_DEMOS_DIR=... npx vitest run --configLoader runner src/lib/see/axis.validation.test.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { angleDiff, buildSee } from "./index";

const dir = process.env.SEE_DEMOS_DIR;

describe.skipIf(!dir || !existsSync(dir))("frontal QRS axis vs the API's measured axis (demo readings)", () => {
  it("agrees within 15 degrees on most demos", () => {
    const rows: string[] = [];
    let within = 0;
    let korsWithin = 0;
    let total = 0;
    for (const f of readdirSync(dir as string).filter((x) => x.endsWith(".json")).sort()) {
      const a = JSON.parse(readFileSync(join(dir as string, f), "utf8"));
      const s = buildSee(a);
      if (!s.ok || !s.loop || s.apiAxisDeg === null) { rows.push(`${f}\t-\t-\t-\t${s.ok ? "no loop/axis" : s.problem}`); continue; }
      const d = angleDiff(s.loop.limbAxisDeg as number, s.apiAxisDeg);
      const dk = angleDiff(s.loop.qrsAxisDeg, s.apiAxisDeg);
      total++;
      if (d <= 15) within++;
      if (dk <= 15) korsWithin++;
      rows.push(`${f.replace(".json", "")}\t${s.apiAxisDeg.toFixed(0)}\t${(s.loop.limbAxisDeg as number).toFixed(0)}\t${d.toFixed(0)}\t${s.loop.qrsAxisDeg.toFixed(0)}\t${dk.toFixed(0)}\t${s.rhythm.beats.length} beats, ${s.rhythm.regularity}, med ${s.mb.nBeats}, ${s.variants.join("+") || "-"}`);
    }
    const table = `demo\tAPI axis\tour 12-lead axis\t|diff|\tKors loop frontal angle\t|diff|\tnotes\n${rows.join("\n")}\n`
      + `12-lead axis within 15°: ${within}/${total}; Kors loop within 15°: ${korsWithin}/${total}`;
    if (process.env.SEE_AXIS_OUT) writeFileSync(process.env.SEE_AXIS_OUT, table);
    expect(within / total).toBeGreaterThanOrEqual(0.9);
  });
});
