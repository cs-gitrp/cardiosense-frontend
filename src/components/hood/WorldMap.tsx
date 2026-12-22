/** A world of dots (equirectangular, from coarse hand-drawn outlines, Antarctica left out) with numbered places, and a
 * line from where the models learned to each place they were tested. It shows where, not borders. */

type LonLat = [number, number];

const LAND: LonLat[][] = [
  // North America
  [[-168, 66], [-162, 70], [-140, 70], [-120, 72], [-95, 72], [-80, 73], [-62, 66], [-55, 52], [-66, 45], [-70, 42], [-76, 35], [-81, 31],
    [-80, 25], [-84, 30], [-90, 29], [-97, 27], [-97, 22], [-92, 18], [-87, 21], [-84, 15], [-83, 9], [-78, 8], [-80, 7], [-86, 13],
    [-92, 14], [-105, 20], [-110, 23], [-112, 30], [-117, 32], [-121, 35], [-124, 40], [-124, 48], [-130, 54], [-140, 59], [-150, 60],
    [-158, 57], [-165, 60]],
  // Greenland
  [[-55, 60], [-45, 60], [-20, 70], [-20, 80], [-40, 83], [-65, 80], [-60, 75], [-55, 68]],
  // South America
  [[-78, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-35, -5], [-38, -13], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -42],
    [-68, -50], [-70, -55], [-74, -50], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -6], [-80, 0], [-77, 4]],
  // Eurasia
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [0, 50], [5, 53], [8, 57], [5, 62], [15, 69], [28, 71], [40, 67], [60, 70], [80, 73],
    [100, 78], [120, 73], [140, 72], [160, 70], [180, 68], [180, 65], [170, 60], [162, 56], [155, 59], [142, 53], [140, 47], [130, 42],
    [127, 39], [126, 35], [122, 40], [118, 38], [122, 30], [120, 24], [110, 21], [106, 17], [109, 12], [105, 9], [100, 13], [100, 3],
    [103, 1], [98, 8], [94, 16], [90, 22], [86, 20], [80, 15], [77, 8], [72, 20], [67, 25], [57, 25], [56, 27], [50, 30], [48, 29],
    [55, 22], [59, 22], [52, 16], [43, 13], [39, 21], [34, 28], [32, 31], [35, 36], [27, 37], [26, 40], [23, 38], [22, 37], [19, 42],
    [13, 45], [16, 41], [18, 40], [15, 38], [12, 42], [9, 44], [3, 43], [-1, 37], [-6, 36]],
  // Africa
  [[-17, 21], [-17, 15], [-12, 7], [-8, 4], [-2, 5], [8, 4], [9, 2], [12, -6], [13, -12], [12, -18], [15, -27], [18, -34], [20, -35],
    [26, -34], [32, -29], [35, -24], [35, -18], [40, -15], [40, -10], [39, -5], [42, 0], [51, 11], [44, 11], [43, 13], [39, 21],
    [34, 28], [32, 31], [25, 32], [20, 31], [12, 33], [10, 37], [3, 37], [-2, 35], [-6, 36], [-10, 30], [-13, 27]],
  // Australia
  [[114, -22], [114, -34], [118, -35], [124, -34], [131, -31], [137, -34], [140, -38], [147, -39], [150, -37], [153, -28], [153, -25],
    [146, -19], [142, -11], [136, -12], [136, -16], [131, -12], [126, -14], [122, -18]],
  // Great Britain, Japan, Madagascar
  [[-6, 50], [1, 51], [2, 53], [-2, 56], [-3, 59], [-6, 58], [-5, 55], [-3, 54], [-5, 52]],
  [[130, 31], [132, 34], [136, 35], [140, 36], [142, 40], [141, 45], [144, 43], [140, 41], [139, 38], [136, 37], [132, 35]],
  [[43, -12], [50, -15], [48, -25], [44, -24]],
];

const TOP = 78, LEFT = -132, W = 292, H = 122, STEP = 2.5;
const x = (lon: number) => lon - LEFT;
const y = (lat: number) => TOP - lat;

function inside([px, py]: LonLat, poly: LonLat[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
let ground = "";
/** Every land dot as one path, worked out once. */
function land(): string {
  if (ground) return ground;
  for (let r = 0, lat = TOP; lat > TOP - H; lat -= STEP * 0.87, r++) for (let lon = LEFT + (r % 2 ? STEP / 2 : 0); lon < LEFT + W; lon += STEP) if (LAND.some((q) => inside([lon, lat], q))) ground += `M${x(lon).toFixed(1)} ${y(lat).toFixed(1)}h0`;
  return ground;
}

export interface Marker { id: string; n: number; lon: number; lat: number; kind: "learned" | "tested" | "photos"; label: string }

/** A line that leaves home and comes down on the place, higher the further it goes. */
export function arc(a: Marker, b: Marker): string {
  const ax = x(a.lon), ay = y(a.lat), bx = x(b.lon), by = y(b.lat), far = Math.hypot(bx - ax, by - ay);
  return `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax + bx) / 2).toFixed(1)} ${(Math.min(ay, by) - far * 0.22).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

export function WorldMap({ markers, label, on, onPick }: { markers: Marker[]; label: string; /** the chosen place */ on?: string; onPick?: (id: string) => void }) {
  const home = markers.find((m) => m.kind === "learned");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="wm-map">
      <path d={land()} className="wm-land" />
      {home && markers.filter((m) => m.kind === "tested").map((m, i) => <path key={m.id} d={arc(home, m)} pathLength={1} className="wm-arc" data-on={on === m.id || undefined} style={{ ["--i" as string]: i }} />)}
      {markers.map((m) => (
        <g key={m.id} transform={`translate(${x(m.lon)},${y(m.lat)})`} className="wm-site" data-kind={m.kind} data-on={on === m.id || undefined} onClick={onPick && (() => onPick(m.id))} onPointerEnter={onPick && ((e) => { if (e.pointerType === "mouse") onPick(m.id); })}>
          <title>{m.label}</title>
          {m.kind === "learned" && <circle r="4.6" className="wm-ring" />}
          {m.kind === "photos" ? <rect x="-3.1" y="-3.1" width="6.2" height="6.2" rx="1" /> : <circle r={m.kind === "learned" ? 4.6 : 3.3} />}
          <text y="1.35" textAnchor="middle" fontSize="3.8" fontFamily="var(--font-hm)">{m.n}</text>
        </g>
      ))}
    </svg>
  );
}
