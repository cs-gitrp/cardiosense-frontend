import { useMemo } from "react";
import { leadCells } from "@/lib/coach/layouts";
import type { Quad } from "@/lib/coach/image";
import type { Live } from "./useCoach";

const pts = (q: Quad) => q.map(([x, y]) => `${(x * 1000).toFixed(1)},${(y * 1000).toFixed(1)}`).join(" ");

/** The page's outline as it is found and, once the layout is known, the cells of the leads, drawn over the video. */
export function Overlay({ live }: { live: Live | null }) {
  const v = live?.verdict, page = live?.reading.page;
  const cells = useMemo(() => (live?.model && v?.layout ? leadCells(v.layout, live.model.block) : []), [live?.model, v?.layout]);
  if (!live || !page) return null;
  const good = v?.ready;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden data-testid="coach-overlay">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <polygon points={pts(page.quad)} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <polygon points={pts(page.quad)} fill="none" stroke={good ? "#5ef0b0" : "#ffffff"} strokeWidth={3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" data-ready={good} />
        {cells.map(({ lead, quad }) => {
          const bad = v?.leads.includes(lead);
          return <polygon key={lead} points={pts(quad)} fill={bad ? "rgba(217,119,6,0.35)" : "none"} stroke={bad ? "#fbbf24" : "rgba(255,255,255,0.7)"} strokeWidth={bad ? 2 : 1} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      {cells.map(({ lead, quad }) => (
        <span key={lead} className="absolute rounded px-1 font-mono text-[10px] leading-4 text-white" style={{ left: `${quad[0][0] * 100}%`, top: `${quad[0][1] * 100}%`, background: "rgba(0,0,0,0.6)" }}>{lead}</span>
      ))}
    </div>
  );
}
