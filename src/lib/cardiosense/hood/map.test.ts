import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import golden from "./fixtures/map-golden.json";
import {
  CORE_FILES, decodeCore, dequantise, familiarityBand, indexOfEcg, labelsOf, nearest, percentileOf, placeAt, placeRecord,
  view, withEmbeddings, type MapData, type MapMeta,
} from "./map";

const DIR = resolve(__dirname, "../../../../public/map");
const buf = (name: string) => {
  const b = readFileSync(resolve(DIR, name));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const meta = JSON.parse(readFileSync(resolve(DIR, "meta.json"), "utf8")) as MapMeta;
let cached: MapData | null = null;
function map(): MapData {
  if (!cached) {
    const core = decodeCore(meta, Object.fromEntries(CORE_FILES.map((n) => [n, buf(n)])) as never);
    cached = withEmbeddings(core, buf("embeddings_int8.bin"));
  }
  return cached;
}

describe("decoding", () => {
  it("dequantises int8 per dimension as z = q * scale + offset", () => {
    const z = dequantise(new Int8Array([127, -127, 0, 1]), [0.5, 2], [1, -1]);
    expect(Array.from(z)).toEqual([64.5, -255, 1, 1]);
  });
  it("refuses a file whose size is not what meta.json says", () => {
    expect(() => view("x.bin", new ArrayBuffer(3), { dtype: "u1", shape: [4], bytes: 4 })).toThrow(/x.bin/);
  });
  it("decodes every asset with meta.json's shapes", () => {
    const m = map();
    expect(m.coords.length).toBe(meta.n * 3);
    expect(m.embeddings!.length).toBe(meta.n * meta.dims);
    expect(m.n).toBe(21799);
    for (let i = 0; i < m.coords.length; i++) expect(Math.abs(m.coords[i])).toBeLessThanOrEqual(1.0001);
    const folds = new Set(Array.from(m.fold));
    expect(Array.from(folds).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(Array.from(m.superclass).every((s) => s === 255 || s < meta.superclasses.length)).toBe(true);
  });
  it("reads each record's labels from the packed bits (the dominant statement is among them)", () => {
    const m = map();
    for (const i of [0, 100, 5000, 21798]) {
      const d = m.dominant[i];
      if (d !== 255) expect(labelsOf(m, i)).toContain(meta.statements[d].code);
    }
  });
});

describe("placement, against the server's own numbers (api/tests/data/served_golden.json)", () => {
  const cases = Object.entries(golden as Record<string, { neighbours: number[]; percentile: number; position: number[] }>);
  it("covers every demo ECG", () => expect(cases.length).toBe(11));
  it.each(cases)("%s: same 15 neighbours, position and familiarity as the server", (name, want) => {
    const m = map();
    const i = indexOfEcg(m, Number(name.slice(5, 10)));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(m.fold[i]).toBe(10);
    const p = placeRecord(m, i);
    expect(p.neighbours.map((n) => n.ecg_id)).toEqual(want.neighbours);
    p.position.forEach((v, a) => expect(v).toBeCloseTo(want.position[a], 3));
    // the job placed every fold-10 record by the same rule: the stored coordinates agree too
    p.position.forEach((v, a) => expect(v).toBeCloseTo(m.coords[i * 3 + a], 3));
    expect(p.familiarity.percentile).toBeCloseTo(want.percentile, 1);
  });
});

describe("search and familiarity helpers", () => {
  it("nearest returns the closest first and honours the fold filter", () => {
    const m = map();
    const q = m.embeddings!.subarray(0, meta.dims);
    const nb = nearest(m, q, 5, (f) => f <= 8);
    expect(nb[0].distance).toBeLessThanOrEqual(nb[4].distance);
    expect(nb.every((x) => m.fold[x.index] <= 8)).toBe(true);
  });
  it("places a point at its only neighbour", () => {
    const m = map();
    const p = placeAt(m, [{ index: 7, distance: 0 }]);
    p.forEach((v, a) => expect(v).toBeCloseTo(m.coords[21 + a], 5));
  });
  it("percentiles interpolate the stored quantiles like numpy.interp", () => {
    const q = meta.familiarity.quantiles;
    expect(percentileOf(q[0] - 1, q)).toBe(0);
    expect(percentileOf(q[100] + 1, q)).toBe(100);
    expect(percentileOf(q[50], q)).toBeCloseTo(50, 6);
    expect(percentileOf((q[10] + q[11]) / 2, q)).toBeCloseTo(10.5, 6);
  });
  it("bands familiarity by the stored 95th and 99th percentiles", () => {
    const { p95, p99 } = meta.familiarity.thresholds;
    expect(familiarityBand({ score: p95 - 1, percentile: 50, unfamiliar: false, unfamiliar_above_percentile: 99 }, meta)).toBe("usual");
    expect(familiarityBand({ score: (p95 + p99) / 2, percentile: 97, unfamiliar: false, unfamiliar_above_percentile: 99 }, meta)).toBe("edge");
    expect(familiarityBand({ score: p99 + 1, percentile: 100, unfamiliar: true, unfamiliar_above_percentile: 99 }, meta)).toBe("unfamiliar");
  });
});
