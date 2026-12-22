/**
 * The model's map in the browser: the static assets in public/map (copied by scripts/make-hood-data.mjs from the
 * backend's ml/results/evidence/map, SHA-256 checked there and again here), decoded exactly as the backend's
 * cardiosense_ml/evidence/mapping.py and place.py define them:
 *   z = q * scale + offset (int8, per dimension); exact Euclidean search among folds 1-9; position = distance-weighted
 *   mean (w = 1 / (d + 1e-6)) of the k nearest positions; familiarity = mean distance to the k nearest folds 1-8 points,
 *   a percentile through fold 9's 101 quantiles.
 * Everything here is pure (no DOM), so it is unit-tested against the backend's own numbers.
 */

export const MAP_BASE = "/map";
export const NONE = 255;
const EPS = 1e-6;

export interface MapFileSpec { dtype: string; shape: number[]; bytes: number; sha256?: string; about?: string; for?: string }
export interface PowerRow {
  n_probe: number; n_clean: number; auc: number; auc_ci95: [number, number];
  flagged_share: Record<string, { probe: number; clean: number }>;
}
export interface MapMeta {
  version: number; n: number; dims: number; k: number; glow: number;
  statements: { code: string; name: string }[];
  superclasses: string[];
  embedding: { model: string; dims_raw: number; pca_fit: string; pca_explained_variance: number };
  quantisation: { rule: string; scale: number[]; offset: number[] };
  layout: { method: string; placement_check: { n: number; median_shift: number; median_nearest_gap: number } };
  familiarity: {
    quantiles: number[]; unfamiliar_above_percentile: number; thresholds: { p95: number; p99: number };
    n_calibration: number; fold10: { n: number; median_percentile: number }; power: Record<string, PowerRow>;
  };
  agreement_fold10: {
    k: number; glow: number;
    superclass_top1: { n: number; agreement: number; majority_class_rate: number; shuffled_labels: number };
    dominant_in_nearest5: { n: number; mean_share: number; any_of_5: number };
    knn_label_auc: { statements: number; macro_auc: number };
  };
  files: Record<string, MapFileSpec>;
  total_bytes: number;
  license: string;
}

/** What the API adds to a reading of a full 12-lead ECG (backend place.py). */
export interface MapNeighbour {
  ecg_id: number; fold: number; distance: number; dominant: string | null; superclass: string | null; labels: string[];
  /** true when GET /v1/neighbours/{ecg_id} can serve its beat (absent: unknown, so not offered) */
  can_open?: boolean;
}
export interface MapPlacement {
  version: number; k: number; glow: number;
  position: [number, number, number];
  neighbours: MapNeighbour[];
  familiarity: { score: number; percentile: number; unfamiliar: boolean; unfamiliar_above_percentile: number };
}

/** The decoded map. Typed arrays share the downloaded buffers (no copies). */
export interface MapData {
  meta: MapMeta;
  n: number;
  coords: Float32Array; // n x 3
  superclass: Uint8Array;
  dominant: Uint8Array;
  fold: Uint8Array;
  ecgId: Int32Array;
  labels: Uint8Array; // n x bytesPerRow, little bit order
  bytesPerRow: number;
  /** filled by withEmbeddings() when a search is needed (2.8 MB) */
  embeddings?: Float32Array; // n x dims, dequantised
}

export const CORE_FILES = ["coords_f32.bin", "superclass_u8.bin", "dominant_u8.bin", "fold_u8.bin", "ecg_id_i32.bin", "labels_bits_u8.bin"] as const;

/** Little-endian typed view of a buffer, checked against its meta.json spec (byte size and shape). */
export function view(name: string, buf: ArrayBuffer, spec: MapFileSpec): Float32Array | Int32Array | Uint8Array | Int8Array {
  if (buf.byteLength !== spec.bytes) throw new Error(`${name}: ${buf.byteLength} bytes, meta.json says ${spec.bytes}`);
  const count = spec.shape.reduce((a, b) => a * b, 1);
  const littleEndianHost = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const multiByte = spec.dtype === "f4" || spec.dtype === "i4";
  if (multiByte && !littleEndianHost) {
    const dv = new DataView(buf);
    const out = spec.dtype === "f4" ? new Float32Array(count) : new Int32Array(count);
    for (let i = 0; i < count; i++) out[i] = spec.dtype === "f4" ? dv.getFloat32(i * 4, true) : dv.getInt32(i * 4, true);
    return out;
  }
  switch (spec.dtype) {
    case "f4": return new Float32Array(buf, 0, count);
    case "i4": return new Int32Array(buf, 0, count);
    case "u1": return new Uint8Array(buf, 0, count);
    case "i1": return new Int8Array(buf, 0, count);
    default: throw new Error(`${name}: unknown dtype ${spec.dtype}`);
  }
}

/** z = q * scale + offset, per dimension (float32, as the backend's dequantise). */
export function dequantise(q: Int8Array, scale: number[], offset: number[]): Float32Array {
  const d = scale.length;
  const out = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) {
    const j = i % d;
    out[i] = Math.fround(Math.fround(q[i] * Math.fround(scale[j])) + Math.fround(offset[j]));
  }
  return out;
}

export function decodeCore(meta: MapMeta, bufs: Record<(typeof CORE_FILES)[number], ArrayBuffer>): MapData {
  const f = meta.files;
  const labels = view("labels_bits_u8.bin", bufs["labels_bits_u8.bin"], f["labels_bits_u8.bin"]) as Uint8Array;
  return {
    meta,
    n: meta.n,
    coords: view("coords_f32.bin", bufs["coords_f32.bin"], f["coords_f32.bin"]) as Float32Array,
    superclass: view("superclass_u8.bin", bufs["superclass_u8.bin"], f["superclass_u8.bin"]) as Uint8Array,
    dominant: view("dominant_u8.bin", bufs["dominant_u8.bin"], f["dominant_u8.bin"]) as Uint8Array,
    fold: view("fold_u8.bin", bufs["fold_u8.bin"], f["fold_u8.bin"]) as Uint8Array,
    ecgId: view("ecg_id_i32.bin", bufs["ecg_id_i32.bin"], f["ecg_id_i32.bin"]) as Int32Array,
    labels,
    bytesPerRow: f["labels_bits_u8.bin"].shape[1],
  };
}

export function withEmbeddings(map: MapData, buf: ArrayBuffer): MapData {
  const q = view("embeddings_int8.bin", buf, map.meta.files["embeddings_int8.bin"]) as Int8Array;
  return { ...map, embeddings: dequantise(q, map.meta.quantisation.scale, map.meta.quantisation.offset) };
}

/** Every statement code a record carries (packed bits, little bit order). */
export function labelsOf(map: MapData, i: number): string[] {
  const out: string[] = [];
  const codes = map.meta.statements;
  for (let j = 0; j < codes.length; j++) {
    if ((map.labels[i * map.bytesPerRow + (j >> 3)] >> (j & 7)) & 1) out.push(codes[j].code);
  }
  return out;
}

export function indexOfEcg(map: MapData, ecgId: number): number {
  for (let i = 0; i < map.n; i++) if (map.ecgId[i] === ecgId) return i;
  return -1;
}

/** The k nearest rows (exact Euclidean on the dequantised vectors) among rows whose fold passes `among`. */
export function nearest(map: MapData, query: Float32Array, k: number, among: (fold: number) => boolean): { index: number; distance: number }[] {
  const e = map.embeddings;
  if (!e) throw new Error("embeddings not loaded");
  const d = map.meta.dims;
  const best: { index: number; d2: number }[] = [];
  for (let i = 0; i < map.n; i++) {
    if (!among(map.fold[i])) continue;
    let s = 0;
    const o = i * d;
    for (let j = 0; j < d; j++) {
      const x = query[j] - e[o + j];
      s += x * x;
    }
    if (best.length < k) best.push({ index: i, d2: s });
    else if (s < best[k - 1].d2) best[k - 1] = { index: i, d2: s };
    else continue;
    for (let p = best.length - 1; p > 0 && best[p - 1].d2 > best[p].d2; p--) [best[p - 1], best[p]] = [best[p], best[p - 1]];
  }
  return best.map((b) => ({ index: b.index, distance: Math.sqrt(b.d2) }));
}

/** Distance-weighted mean (w = 1 / (d + 1e-6)) of the neighbours' positions. */
export function placeAt(map: MapData, nb: { index: number; distance: number }[]): [number, number, number] {
  let wsum = 0;
  const p = [0, 0, 0];
  for (const { index, distance } of nb) {
    const w = 1 / (distance + EPS);
    wsum += w;
    for (let a = 0; a < 3; a++) p[a] += w * map.coords[index * 3 + a];
  }
  return [p[0] / wsum, p[1] / wsum, p[2] / wsum];
}

/** Percentile (0-100) of a familiarity score through the 101 stored quantiles, linear between them (np.interp). */
export function percentileOf(score: number, quantiles: number[]): number {
  const n = quantiles.length;
  if (score <= quantiles[0]) return 0;
  if (score >= quantiles[n - 1]) return 100;
  let i = 1;
  while (quantiles[i] < score) i++;
  const lo = quantiles[i - 1], hi = quantiles[i];
  const step = 100 / (n - 1);
  return hi === lo ? i * step : (i - 1) * step + ((score - lo) / (hi - lo)) * step;
}

/** The placement of a record already on the map (e.g. a fold-10 demo ECG), computed in the browser by the same
 * rules as the server: neighbours among folds 1-9, familiarity against folds 1-8. */
export function placeRecord(map: MapData, i: number): MapPlacement {
  const { dims, k, glow, superclasses, familiarity } = map.meta;
  const q = map.embeddings!.subarray(i * dims, (i + 1) * dims);
  const nb = nearest(map, q, k + 1, (f) => f <= 9).filter((x) => x.index !== i).slice(0, k);
  const ref = nearest(map, q, k + 1, (f) => f <= 8).filter((x) => x.index !== i).slice(0, k);
  const score = ref.reduce((a, b) => a + b.distance, 0) / ref.length;
  return {
    version: 1, k, glow,
    position: placeAt(map, nb),
    neighbours: nb.map(({ index, distance }) => ({
      ecg_id: map.ecgId[index], fold: map.fold[index], distance,
      dominant: map.dominant[index] === NONE ? null : map.meta.statements[map.dominant[index]].code,
      superclass: map.superclass[index] === NONE ? null : superclasses[map.superclass[index]],
      labels: labelsOf(map, index),
    })),
    familiarity: {
      score, percentile: percentileOf(score, familiarity.quantiles),
      unfamiliar: score > familiarity.thresholds.p99, unfamiliar_above_percentile: familiarity.unfamiliar_above_percentile,
    },
  };
}

async function sha256Hex(buf: ArrayBuffer): Promise<string | null> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) return null; // e.g. plain http on a LAN address: the size check still applies
  const h = new Uint8Array(await subtle.digest("SHA-256", buf));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function fetchBin(name: string, spec: MapFileSpec, signal?: AbortSignal): Promise<ArrayBuffer> {
  const r = await fetch(`${MAP_BASE}/${name}`, { signal });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const buf = await r.arrayBuffer();
  const sha = await sha256Hex(buf);
  if (sha && spec.sha256 && sha !== spec.sha256) throw new Error(`${name} does not match meta.json`);
  return buf;
}

export async function loadMap(signal?: AbortSignal): Promise<MapData> {
  const r = await fetch(`${MAP_BASE}/meta.json`, { signal });
  if (!r.ok) throw new Error(`meta.json: ${r.status}`);
  const meta = (await r.json()) as MapMeta;
  const bufs = await Promise.all(CORE_FILES.map((n) => fetchBin(n, meta.files[n], signal)));
  return decodeCore(meta, Object.fromEntries(CORE_FILES.map((n, i) => [n, bufs[i]])) as Record<(typeof CORE_FILES)[number], ArrayBuffer>);
}

export async function loadEmbeddings(map: MapData, signal?: AbortSignal): Promise<MapData> {
  if (map.embeddings) return map;
  return withEmbeddings(map, await fetchBin("embeddings_int8.bin", map.meta.files["embeddings_int8.bin"], signal));
}

/** How familiar, in words the page can choose from: "usual" (below the 95th), "less usual" (95th-99th), "unfamiliar". */
export function familiarityBand(p: MapPlacement["familiarity"], meta: Pick<MapMeta, "familiarity">): "usual" | "edge" | "unfamiliar" {
  if (p.unfamiliar) return "unfamiliar";
  return p.score > meta.familiarity.thresholds.p95 ? "edge" : "usual";
}
