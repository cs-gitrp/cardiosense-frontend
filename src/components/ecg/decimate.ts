/**
 * Min/max decimation: when many samples fall on one device pixel, draw each
 * pixel column as its min-max span so peaks (QRS) keep their true height.
 *
 * Buckets are aligned to absolute sample indices (bucket j covers
 * [floor(j * size), floor((j + 1) * size))), not to the first visible sample,
 * so panning does not regroup samples and the envelope does not shimmer.
 */

/** Non-empty buckets covering [start, end), aligned to absolute sample index. */
export function bucketRanges(start: number, end: number, samplesPerBucket: number): { start: Int32Array; end: Int32Array } {
  const spb = Math.max(1, samplesPerBucket);
  const s0: number[] = [];
  const e0: number[] = [];
  if (end > start) {
    const jStart = Math.floor(start / spb);
    const jEnd = Math.ceil(end / spb);
    for (let j = jStart; j < jEnd; j++) {
      const a = Math.max(start, Math.floor(j * spb));
      const b = Math.min(end, Math.floor((j + 1) * spb));
      if (b > a) {
        s0.push(a);
        e0.push(b);
      }
    }
  }
  return { start: Int32Array.from(s0), end: Int32Array.from(e0) };
}

export interface MinMaxBuckets {
  count: number;
  /** Sample range of each bucket, [start, end). */
  start: Int32Array;
  end: Int32Array;
  /** Centre sample index of each bucket (fractional). */
  centre: Float64Array;
  first: Float32Array;
  last: Float32Array;
  min: Float32Array;
  max: Float32Array;
  /** 0 when every sample in the bucket is missing (a gap). */
  valid: Uint8Array;
}

/** Split samples [start, end) into buckets of `samplesPerBucket` (>= 1, may be fractional). */
export function decimateMinMax(values: ArrayLike<number>, start: number, end: number, samplesPerBucket: number): MinMaxBuckets {
  const r = bucketRanges(start, end, samplesPerBucket);
  const count = r.start.length;
  const centre = new Float64Array(count);
  const first = new Float32Array(count);
  const last = new Float32Array(count);
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  const valid = new Uint8Array(count);
  for (let k = 0; k < count; k++) {
    const a = r.start[k];
    const b = r.end[k];
    let lo = Infinity;
    let hi = -Infinity;
    let f = NaN;
    let l = NaN;
    for (let i = a; i < b; i++) {
      const v = values[i];
      if (Number.isNaN(v)) continue;
      if (Number.isNaN(f)) f = v;
      l = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    centre[k] = (a + b - 1) / 2;
    if (Number.isNaN(f)) {
      first[k] = last[k] = min[k] = max[k] = NaN;
      valid[k] = 0;
    } else {
      first[k] = f;
      last[k] = l;
      min[k] = lo;
      max[k] = hi;
      valid[k] = 1;
    }
  }
  return { count, start: r.start, end: r.end, centre, first, last, min, max, valid };
}

/** Largest value per bucket (for the attribution band). NaN-free input expected. */
export function bucketMax(
  values: ArrayLike<number>,
  start: number,
  end: number,
  samplesPerBucket: number,
): { start: Int32Array; end: Int32Array; max: Float32Array } {
  const r = bucketRanges(start, end, samplesPerBucket);
  const max = new Float32Array(r.start.length);
  for (let k = 0; k < max.length; k++) {
    let m = 0;
    for (let i = r.start[k]; i < r.end[k]; i++) if (values[i] > m) m = values[i];
    max[k] = m;
  }
  return { start: r.start, end: r.end, max };
}
