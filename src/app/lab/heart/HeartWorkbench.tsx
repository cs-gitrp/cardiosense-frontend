"use client";
import { HeartFigure } from "@/components/see/LivingHeart";
import { VARIANTS, heartPlan, stillFrames, type BeatTimings, type Variant } from "@/lib/see";

/** Textbook timings (ms from R), the same for every variant so only the conduction differs; the QRS widens where the
 *  finding widens it. These are illustrations, not anyone's measurements. */
const base: BeatTimings = {
  pOn: -220, pOff: -120, qrsOn: -40, qrsOff: 50, tOn: 160, tOff: 380, prMs: 180, qrsMs: 90, qtMs: 420, rrMs: 900,
  source: { pr: "measured", qrs: "measured", qt: "measured" },
};
const wide = (q: number): BeatTimings => ({ ...base, qrsOff: base.qrsOn + q, qrsMs: q });
const TIMINGS: Partial<Record<Variant, BeatTimings>> = {
  crbbb: wide(140), clbbb: wide(150), paced: wide(160), ivcd: wide(125),
  avb1: { ...base, pOn: -320, pOff: -220, prMs: 280 },
};
const W = { start: -400, end: 560 };

export default function HeartWorkbench() {
  return (
    <main className="mx-auto max-w-[1400px] px-6 py-12">
      <h1 className="display-m">Living heart: every variant</h1>
      <p className="lede mt-3">Five moments of one beat on fixed textbook timings, the QRS widened where the finding widens it. Workbench only.</p>
      {(["none", ...VARIANTS] as const).map((v) => {
        const t = (v !== "none" && TIMINGS[v]) || base;
        const variants = v === "none" ? [] : [v];
        const plan = heartPlan(t, variants, W);
        return (
          <section key={v} className="mt-10" aria-label={v}>
            <h2 className="title-item">{v === "none" ? "usual" : v}</h2>
            <div className="mt-3 grid grid-cols-5 gap-3">
              {stillFrames(t, plan.atria).map((f, i) => (
                <figure key={i}>
                  <HeartFigure plan={plan} ms={f.ms} plain={false} label={`${v} at ${Math.round(f.ms)} ms`} />
                  <figcaption className="text-center text-xs text-ink-3">{f.phase} · {Math.round(f.ms)} ms</figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
