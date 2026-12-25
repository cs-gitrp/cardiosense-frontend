import type { Display } from "@/lib/cardiosense/types";
import { PAPER, traceLayout } from "@/lib/keep/paper";

const MINOR = "#f6c9d3";
const MAJOR = "#e48aa0";
const INK = "#111111";

/** The 12-lead at true scale: the SVG is sized in mm and 1 viewBox unit = 1 mm. */
export function PrintTrace({ display, notRecorded = "not recorded" }: { display: Display; notRecorded?: string }) {
  const L = traceLayout(display);
  const minor: string[] = [];
  const major: string[] = [];
  for (let x = 0; x <= L.widthMm; x += 1) (x % 5 === 0 ? major : minor).push(`M${x} 0V${L.heightMm}`);
  for (let y = 0; y <= L.heightMm; y += 1) (y % 5 === 0 ? major : minor).push(`M0 ${y}H${L.widthMm}`);
  return (
    <svg data-testid="print-trace" data-trace width={`${L.widthMm}mm`} height={`${L.heightMm}mm`} viewBox={`0 0 ${L.widthMm} ${L.heightMm}`}
      role="img" aria-label="12-lead ECG at 25 mm/s and 10 mm/mV" style={{ display: "block", maxWidth: "none" }}>
      <rect width={L.widthMm} height={L.heightMm} fill="#ffffff" />
      <path d={minor.join("")} stroke={MINOR} strokeWidth={0.1} fill="none" />
      <path d={major.join("")} stroke={MAJOR} strokeWidth={0.2} fill="none" />
      {L.cal.map((d, i) => <path key={i} data-cal d={d} stroke={INK} strokeWidth={0.3} fill="none" strokeLinejoin="miter" />)}
      {L.cells.map((c, i) => (
        <g key={i}>
          {c.d ? (
            <path data-lead={c.lead} d={c.d} stroke={INK} strokeWidth={0.28} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          ) : (
            <text x={c.xMm + 6} y={c.baselineMm + 1.2} fontSize={3} fill="#555">{notRecorded}</text>
          )}
          <text x={c.xMm + 2} y={c.baselineMm - 11} fontSize={3.4} fontWeight={600} fill={INK} fontFamily="Arial, Helvetica, sans-serif">{c.lead}</text>
        </g>
      ))}
      {L.dividers.flatMap((x) => [0, 1, 2].map((r) => (
        <path key={`${x}-${r}`} d={`M${x} ${r * PAPER.rowMm + PAPER.baselineMm - 4}V${r * PAPER.rowMm + PAPER.baselineMm + 4}`} stroke={INK} strokeWidth={0.3} />
      )))}
    </svg>
  );
}
