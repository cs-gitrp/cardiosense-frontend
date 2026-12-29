"use client";
import { useId } from "react";
import { dotAt, heartStateAt, type HeartPlan, type PathPoint, type Region } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";

/** Points on the schematic (viewBox 0 0 240 262), in the frontal view: the patient's left is on the right. */
const P: Record<PathPoint, [number, number]> = {
  sa: [72, 74],
  av: [113, 115],
  his: [116, 130],
  rbbEnd: [120, 210],
  lbbEnd: [166, 208],
  lafEnd: [190, 154],
  apex: [152, 234],
  rvFocus: [68, 162],
  lvBase: [186, 136],
};

const OUTLINE = "M66 62 C 44 80, 36 114, 47 146 C 58 180, 96 216, 138 242 C 152 250, 169 242, 180 224 C 203 186, 212 142, 199 106 C 192 84, 178 70, 160 64 C 138 56, 88 50, 66 62 Z";
/** The great vessels, drawn only: they carry no signal. */
const VESSELS = "M58 66 C 60 48, 58 34, 58 20 M80 57 C 81 44, 80 32, 80 20 M98 56 C 94 26, 116 6, 144 10 C 168 14, 176 34, 172 62 M122 57 C 120 42, 128 32, 140 34 C 148 35, 151 46, 149 60";
/** Contour slices, as on the home page's heart. */
const SLICES = Array.from({ length: 17 }, (_, k) => { const y = 66 + k * 11; return `M20 ${y + 3} Q 124 ${y + 17} 222 ${y - 5}`; }).join(" ");

const CHAMBERS: { r: Region; d: string }[] = [
  { r: "ra", d: "M0 0 H112 L110 118 L0 128 Z" },
  { r: "la", d: "M118 0 H240 V110 L117 116 Z" },
  { r: "rv", d: "M0 136 L108 126 C 112 170, 128 206, 148 262 H0 Z" },
  { r: "septum", d: "M110 126 L124 124 C 129 165, 144 205, 164 262 H150 C 130 206, 114 170, 110 126 Z" },
  { r: "lv", d: "M126 124 L240 118 V262 H166 C 146 205, 131 165, 126 124 Z" },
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
      stroke={on > 0.05 ? "var(--pen)" : "var(--ink-2)"} strokeOpacity={on > 0.05 ? 0.5 + on / 2 : 0.55}
      strokeDasharray={blocked ? "3 4" : undefined} />
  );
  const rbbBlocked = plan.spans.rbb?.blocked;
  const lbbBlocked = plan.spans.lbb?.blocked;
  // a fascicle drawn blocked on its own (the trunk itself conducting)
  const lafBlocked = !lbbBlocked && plan.spans.laf?.blocked;
  const lpfBlocked = !lbbBlocked && plan.spans.lpf?.blocked;
  const avBlocked = plan.spans.av?.blocked || plan.stopped;
  const text = (x: number, y: number, s: string, anchor: "start" | "middle" | "end" = "middle") => (
    <text x={x} y={y} textAnchor={anchor} className="fill-[color:var(--ink)]" stroke="var(--bg)" strokeWidth={3.5}
      paintOrder="stroke" strokeLinejoin="round" style={{ font: "600 11px var(--font-ht), sans-serif" }}>{s}</text>
  );
  return (
    <svg viewBox="0 4 240 250" className="block h-auto w-full" role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}><path d={OUTLINE} /></clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {CHAMBERS.map((c) => (
          <g key={c.r}>
            <path d={c.d} fill="var(--surface-2)" />
            <path d={c.d} fill="var(--pen)" fillOpacity={0.72 * lv[c.r]} data-region={c.r} data-level={lv[c.r].toFixed(2)} />
          </g>
        ))}
        <path d={SLICES} fill="none" stroke="var(--ink)" strokeOpacity={0.24} strokeWidth={0.9} />
      </g>
      <path d={VESSELS} fill="none" stroke="var(--ink)" strokeOpacity={0.6} strokeWidth={1.3} strokeLinecap="round" />
      <path d={OUTLINE} fill="none" stroke="var(--ink)" strokeWidth={1.5} />
      {/* conduction system */}
      {plan.atria === "sinus" && line(lv.sa + lv.ra, `M${P.sa.join(" ")} L${P.av.join(" ")}`)}
      {line(lv.his, `M${P.av.join(" ")} L${P.his.join(" ")}`)}
      {line(lv.rbb, `M${P.his.join(" ")} L111 168 L${P.rbbEnd.join(" ")}`, rbbBlocked)}
      {line(lv.lbb, `M${P.his.join(" ")} L138 164`, lbbBlocked)}
      {line(lv.lpf, `M138 164 L${P.lbbEnd.join(" ")}`, lbbBlocked || lpfBlocked)}
      {line(lv.laf, `M138 164 L${P.lafEnd.join(" ")}`, lbbBlocked || lafBlocked)}
      {plan.spans.acc && line(lv.acc, "M180 98 L186 136", false)}
      {rbbBlocked && <path d="M106 163 l11 11 m0 -11 l-11 11" stroke="var(--ink)" strokeWidth={2} />}
      {lbbBlocked && <path d="M133 159 l11 11 m0 -11 l-11 11" stroke="var(--ink)" strokeWidth={2} />}
      {lafBlocked && <path d="M158 151 l10 10 m0 -10 l-10 10" stroke="var(--ink)" strokeWidth={2} data-blocked="laf" />}
      {lpfBlocked && <path d="M146 181 l10 10 m0 -10 l-10 10" stroke="var(--ink)" strokeWidth={2} data-blocked="lpf" />}
      {avBlocked && <path d="M100 119 l10 10 m0 -10 l-10 10" stroke="var(--ink)" strokeWidth={2} data-blocked="av" />}
      <circle cx={P.sa[0]} cy={P.sa[1]} r={5} fill={lv.sa > 0.05 ? "var(--pen)" : "var(--surface)"} stroke="var(--ink-2)" strokeWidth={1.5} data-region="sa" />
      <circle cx={P.av[0]} cy={P.av[1]} r={5} fill={lv.av > 0.05 ? "var(--pen)" : "var(--surface)"} stroke="var(--ink-2)" strokeWidth={1.5} data-region="av" />
      {dotXY && <circle cx={dotXY[0]} cy={dotXY[1]} r={small ? 6 : 5} fill="var(--ink)" stroke="var(--surface)" strokeWidth={2} />}
      {!small && (plain ? (
        <>
          {text(124, 93, t("see.heart.top"))}
          {text(130, 202, t("see.heart.bottom"))}
        </>
      ) : (
        <>
          {text(80, 104, t("see.heart.ra"))}
          {text(160, 96, t("see.heart.la"))}
          {text(84, 178, t("see.heart.rv"))}
          {text(176, 174, t("see.heart.lv"))}
          {text(46, 78, t("see.heart.sa"), "end")}
          {text(124, 119, t("see.heart.av"), "start")}
          {(rbbBlocked || lbbBlocked) && text(rbbBlocked ? 100 : 150, 164, t("see.heart.blocked"), rbbBlocked ? "end" : "start")}
          {lafBlocked && text(172, 146, t("see.heart.blocked"), "start")}
          {lpfBlocked && text(160, 196, t("see.heart.blocked"), "start")}
          {avBlocked && text(98, 128, t("see.heart.blocked"), "end")}
        </>
      ))}
    </svg>
  );
}
