/**
 * Between the heart's 3D electrical vector (the vectorcardiogram, Frank axes) and the 12-lead ECG.
 *
 * Forward, vector to leads: the Dower matrix,
 *   Dower GE, Machado HB, Osborne JA. On deriving the electrocardiogram from vectorcardiographic leads.
 *   Clin Cardiol. 1980;3(2):87-95.
 * Back, leads to vector: the inverse Dower matrix,
 *   Edenbrandt L, Pahlm O. Vectorcardiogram synthesized from a 12-lead ECG: superiority of the inverse Dower matrix.
 *   J Electrocardiol. 1988;21(4):361-367.
 * Edenbrandt and Pahlm computed the inverse as the least-squares (pseudo-)inverse of Dower's matrix, so the two
 * tables below must satisfy INVERSE_DOWER · DOWER ≈ I to their printed three decimals (dower.test.ts checks it).
 *
 * The plan called the forward step "the inverse Dower matrix"; that name belongs to the 12-lead-to-vector direction.
 * The playground projects with the Dower matrix and uses the inverse to take the generated leads back to the loop.
 *
 * Frank axes, as in src/lib/see/kors.ts: X towards the patient's left, Y towards the feet, Z towards the back.
 * Only I, II and V1-V6 are independent; III, aVR, aVL and aVF follow by Einthoven and Goldberger.
 */
export type Vec3 = [number, number, number];

export const INDEPENDENT = ["I", "II", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
export const LEADS_12 = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
export type Lead12 = (typeof LEADS_12)[number];

/** Dower 1980: lead voltage = row · [X, Y, Z]. Rows in INDEPENDENT order. */
export const DOWER: readonly Vec3[] = [
  [0.632, -0.235, 0.059], // I
  [0.235, 1.066, -0.132], // II
  [-0.515, 0.157, -0.917], // V1
  [0.044, 0.164, -1.387], // V2
  [0.882, 0.098, -1.277], // V3
  [1.213, 0.127, -0.601], // V4
  [1.125, 0.127, -0.086], // V5
  [0.831, 0.076, 0.23], // V6
];

/** Edenbrandt & Pahlm 1988: [X, Y, Z] = INVERSE_DOWER · [I, II, V1..V6]. */
export const INVERSE_DOWER: Record<"X" | "Y" | "Z", readonly number[]> = {
  //   I       II      V1      V2      V3      V4      V5      V6
  X: [0.156, -0.01, -0.172, -0.074, 0.122, 0.231, 0.239, 0.194],
  Y: [-0.227, 0.887, 0.057, -0.019, -0.106, -0.022, 0.041, 0.048],
  Z: [0.022, 0.102, -0.229, -0.31, -0.246, -0.063, 0.055, 0.108],
};

/** The eight independent leads for one vector. */
export function toEight(v: Vec3): number[] {
  return DOWER.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
}

/** All twelve leads (in LEADS_12 order) from I, II and V1-V6. */
export function twelveFromEight(e: ArrayLike<number>): number[] {
  const [I, II, V1, V2, V3, V4, V5, V6] = Array.from(e);
  return [I, II, II - I, -(I + II) / 2, I - II / 2, II - I / 2, V1, V2, V3, V4, V5, V6];
}

/** Back to the vector from I, II and V1-V6. */
export function vectorFromEight(e: ArrayLike<number>): Vec3 {
  const row = (c: readonly number[]) => c.reduce((s, k, i) => s + k * e[i], 0);
  return [row(INVERSE_DOWER.X), row(INVERSE_DOWER.Y), row(INVERSE_DOWER.Z)];
}
