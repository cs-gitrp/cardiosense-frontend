import { useMemo } from "react";
import { leadCells } from "@/lib/coach/layouts";
import type { Quad } from "@/lib/coach/image";
import type { Live } from "./useCoach";

const P = (x: number, y: number) => `${(x * 1000).toFixed(1)},${(y * 1000).toFixed(1)}`;
const pts = (q: Quad) => q.map(([x, y]) => P(x, y)).join(" ");

/** Corner marks on the page as it is found: from each corner, a short stroke along both of its edges. */
function corners(q: Quad, share = 0.14): string[] {
  return q.map(([x, y], i) => {
    const [ax, ay] = q[(i + 3) % 4], [bx, by] = q[(i + 1) % 4];
    return `M${P(x + (ax - x) * share, y + (ay - y) * share)} L${P(x, y)} L${P(x + (bx - x) * share, y + (by - y) * share)}`;
  });
}

/** The page as it is found (a faint outline and corner marks that lock on), and, once the layout is trusted, the
 *  cells of the leads, drawn over the video. */
export function Overlay({ live }: { live: Live | null }) {
  const v = live?.verdict, page = live?.reading.page;
  const cells = useMemo(() => (live?.model && v?.layout ? leadCells(v.layout, live.model.block) : []), [live?.model, v?.layout]);
  if (!live || !page) return null;
  const good = !!v?.ready;
  return (
    <div className="cc-over" aria-hidden data-testid="coach-overlay">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <polygon className="cc-edge" points={pts(page.quad)} data-ready={good} />
        {corners(page.quad).map((d, i) => <path key={i} className="cc-corner" d={d} data-ready={good || undefined} />)}
        {cells.map(({ lead, quad }) => <polygon key={lead} className="cc-cell" points={pts(quad)} data-bad={v?.leads.includes(lead) || undefined} />)}
      </svg>
      {cells.map(({ lead, quad }) => (
        <span key={lead} className="cc-lead" style={{ left: `${quad[0][0] * 100}%`, top: `${quad[0][1] * 100}%` }}>{lead}</span>
      ))}
    </div>
  );
}
