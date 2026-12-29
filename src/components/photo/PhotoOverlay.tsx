"use client";
import { useMemo, useState } from "react";
import { labelAt, tracePath, turnTransform, turnedSize, type LeadLevel, type PhotoImage, type Turn } from "@/lib/cardiosense/photo";
import { useT } from "@/lib/i18n/useT";

const STROKE: Record<LeadLevel, string> = {
  full: "var(--ok)",
  partial: "var(--unsure-mark)",
  little: "var(--unsure-mark)",
  not_found: "var(--unsure-mark)",
  unknown: "var(--ok)",
};

/**
 * The uploaded picture with each lead's box and traced line drawn over it, in the picture's own pixels (the viewBox),
 * so the browser does the scaling and the overlay can't drift from the picture at any width. A turn rotates picture
 * and lines together; the labels are placed after the turn so they stay upright.
 */
export function PhotoOverlay({ image, src, turn, showTraces, leads }: {
  image: PhotoImage; src: string | null; turn: Turn; showTraces: boolean; leads: string[];
}) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const v = { w: image.width, h: image.height, turn };
  const size = turnedSize(image.width, image.height, turn);
  const unit = Math.max(image.width, image.height) / 600; // one "CSS-ish" pixel at a typical display width
  const paths = useMemo(() => leads.map((lead) => {
    const l = image.leads?.[lead];
    const q = image.quality?.leads?.[lead]?.level ?? "unknown";
    return { lead, d: tracePath(l?.traces ?? []), boxes: l?.boxes ?? [], level: q as LeadLevel };
  }), [image, leads]);
  const showPicture = !!src && !failed;
  return (
    <figure className="space-y-2">
      <div className="overflow-hidden rounded-sm border border-line bg-paper">
        <svg viewBox={`0 0 ${size.w} ${size.h}`} className={`block h-auto w-full${showPicture ? " on-photo" : ""}`} role="img" aria-label={t("photo.panel.figure")}>
          <g transform={turnTransform(v)}>
            {showPicture ? (
              <image href={src!} x={0} y={0} width={image.width} height={image.height} preserveAspectRatio="none"
                onError={() => setFailed(true)} />
            ) : (
              <rect x={0} y={0} width={image.width} height={image.height} fill="var(--paper)" />
            )}
            {paths.map((p) => p.boxes.map((b, i) => (
              <polygon key={`${p.lead}-b${i}`} points={b.map(([x, y]) => `${x},${y}`).join(" ")} fill="none"
                stroke="var(--ink-3)" strokeOpacity={0.7} strokeWidth={unit} strokeDasharray={`${unit * 4} ${unit * 3}`} />
            )))}
            {showTraces && paths.map((p) => p.d && (
              <path key={`${p.lead}-t`} d={p.d} fill="none" stroke={STROKE[p.level]} strokeWidth={unit * 1.6}
                strokeLinejoin="round" strokeLinecap="round" opacity={0.9} data-lead={p.lead} />
            ))}
          </g>
          {paths.map((p) => {
            const at = labelAt(p.boxes[0], v);
            if (!at) return null;
            const fs = unit * 11;
            return (
              <g key={`${p.lead}-l`} transform={`translate(${at[0] + unit * 3} ${at[1] + unit * 3})`}>
                <rect width={fs * (0.62 * p.lead.length + 0.7)} height={fs * 1.35} rx={unit * 3} fill="var(--surface)" fillOpacity={0.92} stroke="var(--line-strong)" strokeWidth={unit * 0.6} />
                <text x={fs * 0.35} y={fs * 1.02} fontSize={fs} fontFamily="var(--font-hm, monospace)" fill="var(--ink)">{p.lead}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {!showPicture && <figcaption className="text-xs text-ink-3">{src && failed ? t("photo.panel.pictureFailed") : t("photo.panel.noPicture")}</figcaption>}
    </figure>
  );
}
