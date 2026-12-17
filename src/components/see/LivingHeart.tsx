"use client";
import { useId } from "react";
import { dotAt, heartStateAt, type HeartPlan, type PathPoint, type Region } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";

/** Points on the schematic (viewBox 0 0 240 262), in the frontal view: the patient's left is on the right. */
const P: Record<PathPoint, [number, number]> = {
  sa: [80, 54],
  av: [120, 112],
  his: [120, 128],
  rbbEnd: [98, 206],
  lbbEnd: [146, 200],
  apex: [120, 228],
  rvFocus: [68, 160],
  lvBase: [178, 132],
};

const OUTLINE = "M120 62 C 100 30, 52 26, 40 66 C 30 104, 62 158, 120 238 C 178 158, 210 104, 200 66 C 188 26, 140 30, 120 62 Z";

const CHAMBERS: { r: Region; d: string }[] = [
  { r: "ra", d: "M0 0 H116 V110 H0 Z" },
  { r: "la", d: "M124 0 H240 V110 H124 Z" },
  { r: "rv", d: "M0 118 H112 L114 262 H0 Z" },
  { r: "septum", d: "M114 118 H126 L124 262 H116 Z" },
  { r: "lv", d: "M128 118 H240 V262 H126 Z" },
];

export interface HeartFigureProps {
  plan: HeartPlan;
  ms: number;
  /** Plain labels (Me lens) or anatomical ones. */
  plain: boolean;
  label: string;
  small?: boolean;
}

/** The heart at one moment. Pure: the same props always draw the same picture (the still frames use it too). */
export function HeartFigure({ plan, ms, plain, label, small }: HeartFigureProps) {
  const t = useT();
  const clip = useId().replace(/:/g, "");
  const lv = heartStateAt(plan, ms);
  const dot = dotAt(plan, ms);
  const dotXY = dot ? [P[dot.from][0] + (P[dot.to][0] - P[dot.from][0]) * dot.f, P[dot.from][1] + (P[dot.to][1] - P[dot.from][1]) * dot.f] : null;
  const line = (on: number, d: string, blocked?: boolean) => (
    <path d={d} fill="none" strokeLinecap="round" strokeWidth={small ? 3 : 2.5}
      stroke={on > 0.05 ? "var(--heart)" : "var(--ink-3)"} strokeOpacity={on > 0.05 ? 0.5 + on / 2 : 0.55}
      strokeDasharray={blocked ? "3 4" : undefined} />
  );
  const rbbBlocked = plan.spans.rbb?.blocked;
  const lbbBlocked = plan.spans.lbb?.blocked;
  const text = (x: number, y: number, s: string, anchor: "start" | "middle" | "end" = "middle") => (
    <text x={x} y={y} textAnchor={anchor} className="fill-[color:var(--ink)]" stroke="var(--surface)" strokeWidth={3}
      paintOrder="stroke" strokeLinejoin="round" style={{ font: "600 10px var(--font-sans), sans-serif" }}>{s}</text>
  );
  return (
    <svg viewBox="0 0 240 262" className="block h-auto w-full" role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}><path d={OUTLINE} /></clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {CHAMBERS.map((c) => (
          <g key={c.r}>
            <path d={c.d} fill="var(--surface-3)" />
            <path d={c.d} fill="var(--heart)" fillOpacity={0.8 * lv[c.r]} data-region={c.r} data-level={lv[c.r].toFixed(2)} />
          </g>
        ))}
      </g>
      <path d={OUTLINE} fill="none" stroke="var(--line-strong)" strokeWidth={1.5} />
      {/* conduction system */}
      {plan.atria === "sinus" && line(lv.sa + lv.ra, `M${P.sa.join(" ")} L${P.av.join(" ")}`)}
      {line(lv.his, `M${P.av.join(" ")} L${P.his.join(" ")}`)}
      {line(lv.rbb, `M${P.his.join(" ")} L108 160 L${P.rbbEnd.join(" ")}`, rbbBlocked)}
      {line(lv.lbb, `M${P.his.join(" ")} L134 160 L${P.lbbEnd.join(" ")}`, lbbBlocked)}
      {plan.spans.acc && line(lv.acc, "M170 96 L178 132", false)}
      {rbbBlocked && <path d="M98 166 l10 10 m0 -10 l-10 10" stroke="var(--ink)" strokeWidth={2} />}
      {lbbBlocked && <path d="M134 166 l10 10 m0 -10 l-10 10" stroke="var(--ink)" strokeWidth={2} />}
      <circle cx={P.sa[0]} cy={P.sa[1]} r={5} fill={lv.sa > 0.05 ? "var(--heart)" : "var(--surface)"} stroke="var(--ink-2)" strokeWidth={1.5} data-region="sa" />
      <circle cx={P.av[0]} cy={P.av[1]} r={5} fill={lv.av > 0.05 ? "var(--heart)" : "var(--surface)"} stroke="var(--ink-2)" strokeWidth={1.5} data-region="av" />
      {dotXY && <circle cx={dotXY[0]} cy={dotXY[1]} r={small ? 6 : 5} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2} />}
      {!small && (plain ? (
        <>
          {text(120, 14, t("see.heart.top"))}
          {text(120, 256, t("see.heart.bottom"))}
        </>
      ) : (
        <>
          {text(70, 90, t("see.heart.ra"))}
          {text(170, 90, t("see.heart.la"))}
          {text(80, 178, t("see.heart.rv"))}
          {text(162, 172, t("see.heart.lv"))}
          {text(80, 40, t("see.heart.sa"))}
          {text(130, 108, t("see.heart.av"), "start")}
          {(rbbBlocked || lbbBlocked) && text(rbbBlocked ? 92 : 150, 194, t("see.heart.blocked"), rbbBlocked ? "end" : "start")}
        </>
      ))}
    </svg>
  );
}
