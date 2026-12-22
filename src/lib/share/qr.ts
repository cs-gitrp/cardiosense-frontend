/** A QR code (ISO/IEC 18004), made in the browser so a private link never visits another service. Byte mode, error
 * correction M, versions 1 to 15 (up to 412 bytes): enough for a share link. Checked by reading the codes back with OpenCV. */

// per version: [error-correction bytes per block, blocks in group 1, data bytes in each, blocks in group 2] (level M)
const BLOCKS: [number, number, number, number][] = [
  [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2],
  [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1], [24, 4, 40, 5], [24, 5, 41, 5],
];
const ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function remainder(data: number[], degree: number): number[] {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const rest = [...data, ...new Array(degree).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    if (lead) gen.forEach((g, j) => { rest[i + j] ^= mul(g, lead); });
  }
  return rest.slice(data.length);
}

const bch = (value: number, poly: number, bits: number) => {
  let r = value << bits;
  const top = 31 - Math.clz32(poly);
  for (let i = 31 - Math.clz32(r || 1); i >= top; i = 31 - Math.clz32(r || 1)) r ^= poly << (i - top);
  return (value << bits) | r;
};

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function codewords(bytes: Uint8Array, version: number): number[] {
  const [ec, n1, size, n2] = BLOCKS[version - 1];
  const total = n1 * size + n2 * (size + 1);
  const bits: number[] = [];
  const push = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; data.length < total; i++) data.push(i % 2 ? 0x11 : 0xec);
  const blocks: number[][] = [];
  for (let i = 0, at = 0; i < n1 + n2; i++) { const n = size + (i >= n1 ? 1 : 0); blocks.push(data.slice(at, at + n)); at += n; }
  const checks = blocks.map((b) => remainder(b, ec));
  const out: number[] = [];
  for (let i = 0; i <= size; i++) blocks.forEach((b) => { if (i < b.length) out.push(b[i]); });
  for (let i = 0; i < ec; i++) checks.forEach((c) => out.push(c[i]));
  return out;
}

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0, dark = 0;
  const line = (get: (i: number) => boolean) => {
    let run = 1, bits = get(0) ? 1 : 0;
    for (let i = 1; i <= n; i++) {
      if (i < n && get(i) === get(i - 1)) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
      if (i < n) {
        bits = ((bits << 1) | (get(i) ? 1 : 0)) & 0x7ff;
        if (i >= 10 && (bits === 0x5d0 || bits === 0x05d)) score += 40;
      }
    }
  };
  for (let i = 0; i < n; i++) { line((j) => m[i][j]); line((j) => m[j][i]); }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++;
    if (r + 1 < n && c + 1 < n && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
  }
  return score + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** The code's squares, true = dark, without the quiet border (leave 4 squares around it). Throws when the text is too long. */
export function qr(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = BLOCKS.findIndex(([, n1, size, n2], i) => (n1 * size + n2 * (size + 1)) * 8 >= 4 + (i < 9 ? 8 : 16) + bytes.length * 8) + 1;
  if (!version) throw new Error("too long for a QR code");
  const n = 17 + 4 * version;
  const m: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixed: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r: number, c: number, v: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) { m[r][c] = v; fixed[r][c] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]]) {
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.max(Math.abs(i), Math.abs(j)); set(r + i, c + j, d !== 2 && d !== 4); }
  }
  const at = ALIGN[version - 1];
  at.forEach((r, i) => at.forEach((c, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === at.length - 1) || (i === at.length - 1 && j === 0)) return;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) set(r + a, c + b, Math.max(Math.abs(a), Math.abs(b)) !== 1);
  }));
  const format = (mask: number) => {
    const f = bch(mask, 0x537, 10) ^ 0x5412; // level M is 00
    for (let i = 0; i < 15; i++) {
      const v = ((f >> i) & 1) === 1;
      set(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, v);
      set(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, v);
    }
    set(n - 8, 8, true);
  };
  format(0);
  if (version >= 7) {
    const f = bch(version, 0x1f25, 12);
    for (let i = 0; i < 18; i++) { const v = ((f >> i) & 1) === 1, a = Math.floor(i / 3), b = n - 11 + (i % 3); set(a, b, v); set(b, a, v); }
  }
  const words = codewords(bytes, version);
  let k = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
      const r = up ? n - 1 - i : i;
      if (!fixed[r][c]) { m[r][c] = k < words.length * 8 && ((words[k >> 3] >> (7 - (k & 7))) & 1) === 1; k++; }
    }
  }
  const flip = (mask: number) => { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed[r][c] && MASKS[mask](r, c)) m[r][c] = !m[r][c]; };
  let best = 0, least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    flip(mask); format(mask);
    const p = penalty(m);
    if (p < least) { least = p; best = mask; }
    flip(mask);
  }
  flip(best); format(best);
  return m;
}

/** One SVG path for the dark squares, in a viewBox of `size` with the 4-square quiet border. */
export function qrPath(text: string): { path: string; size: number } {
  const m = qr(text);
  let path = "";
  m.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c]) { let w = 1; while (row[c + w]) w++; path += `M${c + 4} ${r + 4}h${w}v1h-${w}z`; c += w; } });
  return { path, size: m.length + 8 };
}
