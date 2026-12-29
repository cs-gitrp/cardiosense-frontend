"use client";
import { TIPS, cleanLeads, type Problem, type ProblemKind } from "@/lib/cardiosense/explain";
import { isPhotoAnalysis } from "@/lib/cardiosense/photo";
import { isChild } from "@/lib/cardiosense/safety";
import type { Analysis } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";

/** A schematic of the four limb electrodes with the probably-swapped pair joined by an arrow. */
export function SwapDiagram({ kind }: { kind: "swapArms" | "swapArmLeg" }) {
  const t = useT();
  const pos = { ra: [34, 46], la: [126, 46], rl: [56, 150], ll: [104, 150] } as const;
  const pair = kind === "swapArms" ? (["ra", "la"] as const) : (["ra", "ll"] as const);
  return (
    <figure className="mt-3">
      <figcaption className="label-mono mb-2">{t("why.diagramTitle")}</figcaption>
      <svg viewBox="0 0 160 180" className="h-40 w-auto" role="img" aria-label={`${t(`why.${pair[0]}`)} ↔ ${t(`why.${pair[1]}`)}`}>
        <circle cx="80" cy="24" r="14" fill="none" stroke="var(--line-strong)" strokeWidth="2" />
        <path d="M80 38v66M80 52L34 46M80 52l46-6M80 104l-24 46M80 104l24 46" fill="none" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
        <path d={`M${pos[pair[0]][0]} ${pos[pair[0]][1] - 4} Q80 ${kind === "swapArms" ? 4 : 110} ${pos[pair[1]][0]} ${pos[pair[1]][1] - 4}`}
          fill="none" stroke="var(--heart)" strokeWidth="1.8" strokeDasharray="4 3" markerEnd="url(#cs-arrow)" markerStart="url(#cs-arrow)" />
        <defs>
          <marker id="cs-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="var(--heart)" />
          </marker>
        </defs>
        {(Object.keys(pos) as (keyof typeof pos)[]).map((k) => (
          <g key={k}>
            <circle cx={pos[k][0]} cy={pos[k][1]} r="7" fill={(pair as readonly string[]).includes(k) ? "var(--heart)" : "var(--surface)"} stroke="var(--ink-2)" strokeWidth="1.5" />
            <text x={pos[k][0]} y={pos[k][1] + 20} textAnchor="middle" fontSize="9" fill="var(--ink-2)">{k.toUpperCase()}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

/** The same problems on a picture of a printout: nobody can lie still or press an electrode again, but they can take the
 *  picture again, and a rough line may be the picture's fault and not the heart recording's. */
const ON_PAPER: Partial<Record<ProblemKind, { cause: string; tips: string[] }>> = {
  flat: { cause: "Flat in {leads}: the reader lost the printed line, or it is flat on the paper too.", tips: ["Compare it with the printout. If the printed line moves there, take the picture again."] },
  noisy: { cause: "Rough in {leads}: blur, a shadow or a fold can do this, and so can the recording itself.", tips: ["Compare the coloured line below with the printed one.", "If they differ, take the picture again, flat and in even light."] },
  wander: { cause: "The line drifts up or down in {leads}: a curled or tilted page does this.", tips: ["Press the page flat and take the picture from straight above."] },
  clipped: { cause: "Cut off at the top or bottom in {leads}: the edge of the page may be outside the picture, or two rows overlap.", tips: ["Get the whole page in, with a little of the table showing around it."] },
  amplitude: { cause: "Impossibly tall in {leads}: the reader may have followed a neighbouring line, or misjudged the grid.", tips: ["Take the picture from straight above, with the small squares in focus."] },
  short: { cause: "Too short a stretch could be traced.", tips: ["Get the full width of the page in the picture."] },
  unreadable: { cause: "Too little of the picture could be followed for a reading worth trusting.", tips: ["Lay the page flat, in even light, with no shadow or glare across the lines.", "Fill the picture with the paper, from straight above.", "A scan, or the PDF from the clinic, reads best."] },
};

/** "Why couldn't we read this?": each problem with its cause, tips, and what the recording still shows. */
export function WhyPanel({ a, problems }: { a: Analysis; problems: Problem[] }) {
  const t = useT();
  const lens = useLens();
  if (!problems.length) return null;
  const clean = cleanLeads(a, problems);
  const refused = a.diagnosis.status === "refused" && !isChild(a.diagnosis), paper = isPhotoAnalysis(a);
  return (
    <section className="rd-panel" aria-labelledby="why-h">
      <h2 id="why-h" className="rd-why-h">
        {refused ? t("why.titleRefused") : t("why.titleCaution")}
      </h2>
      <ul className="mt-3 space-y-4">
        {problems.map((p, i) => {
          const base = `why.${p.kind}` as const;
          const own = paper ? ON_PAPER[p.kind] : undefined, leads = p.leads.join(", ");
          const tips = own?.tips ?? Array.from({ length: TIPS[p.kind] }, (_, j) => t(`${base}.t${j + 1}` as Key));
          return (
            <li key={`${p.kind}-${i}`} className="text-sm">
              <p className="text-ink">{own ? own.cause.replace("{leads}", leads) : t(`${base}.cause` as Key, { leads })}</p>
              {p.said && (p.kind === "other" || (lens === "clinician" && (p.kind === "swapArms" || p.kind === "swapArmLeg"))) && (
                <p className="mt-1 text-xs text-ink-3">{t("why.serverSaid", { msg: p.said })}</p>
              )}
              {tips.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-ink-2">
                  {tips.map((x) => <li key={x}>{x}</li>)}
                </ul>
              )}
              {(p.kind === "swapArms" || p.kind === "swapArmLeg") && <SwapDiagram kind={p.kind} />}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-line pt-3 text-sm text-ink-2">
        {clean.length ? t("why.still", { leads: clean.join(", ") }) : t("why.stillNone")}
      </p>
    </section>
  );
}
