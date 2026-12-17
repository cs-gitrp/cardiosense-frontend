"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { findingFor } from "@/lib/cardiosense/findings";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { auc, pct } from "@/lib/cardiosense/reading";
import { callFromZones, callZones, type LightBundle, type StatementReading } from "@/lib/play/model";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

type CallName = StatementReading["call"];
const CALL_KEY: Record<CallName, Key> = { likely: "reading.calls.likely", "can't tell": "reading.calls.cantTell", unlikely: "reading.calls.unlikely" };
const CALL_STYLE: Record<CallName, string> = {
  likely: "border-[color:var(--heart-line)] bg-likely-soft text-likely",
  "can't tell": "border-[color:var(--call-unsure-line)] bg-unsure-soft text-unsure",
  unlikely: "border-line bg-unlikely-soft text-unlikely",
};
const DOT: Record<CallName, string> = { likely: "bg-likely-mark", "can't tell": "bg-unsure-mark", unlikely: "bg-unlikely-mark" };

/** The codes the watch picker offers first: each has a slider move that shows it changing. */
export const WATCHABLE = ["1AVB", "CRBBB", "IRBBB", "CLBBB", "AFIB", "PVC", "STACH", "SBRAD", "LAFB", "STD_", "LNGQT", "NORM"];

export function CallChip({ call }: { call: CallName }) {
  const t = useT();
  return (
    <span className={cn("chip shrink-0", CALL_STYLE[call])}>
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT[call])} aria-hidden />
      {t(CALL_KEY[call])}
    </span>
  );
}

const p3 = (p: number) => p.toFixed(3);

/** The top findings of the latest reading, each with a button to watch it. */
export function TopFindings({ statements, watch, onWatch, dim }: {
  statements: StatementReading[]; watch: string; onWatch: (code: string) => void; dim: boolean;
}) {
  const t = useT();
  const lens = useLens();
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => [...statements].sort((a, b) => b.p - a.p), [statements]);
  const shown = all ? sorted : sorted.slice(0, 6);
  return (
    <div className={cn(dim && "opacity-60")}>
      <h3 className="font-display text-[14px] font-semibold text-ink">{t("play.model.top")}</h3>
      {lens === "me" && <p className="text-[12.5px] text-ink-3">{t("play.model.topMe")}</p>}
      <ul className="mt-1 divide-y divide-line" aria-label={t("play.model.top")}>
        {shown.map((s) => (
          <li key={s.code} className={cn("flex items-center gap-3 py-2", s.code === watch && "rounded-[10px] bg-heart-soft px-2")}>
            <div className="min-w-0 flex-1">
              <span className="text-[14px] leading-snug text-ink">{s.name}</span>
              {lens === "clinician" && <span className="ml-2 font-mono text-[11px] text-ink-3">{s.code}</span>}
              {lens !== "me" && (
                <div className="mt-1 flex items-center gap-2">
                  <div className="relative h-1.5 flex-1 rounded-full bg-surface-3" aria-hidden>
                    <div className={cn("absolute inset-y-0 left-0 rounded-full", DOT[s.call])} style={{ width: `${Math.max(1.5, s.p * 100)}%` }} />
                    {s.threshold != null && <div className="absolute -bottom-1 -top-1 w-px bg-ink/60" style={{ left: `${s.threshold * 100}%` }} />}
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono text-[12px] tabular-nums text-ink-2">{lens === "clinician" ? p3(s.p) : pct(s.p)}</span>
                </div>
              )}
            </div>
            <CallChip call={s.call} />
            <button type="button" onClick={() => onWatch(s.code)} aria-pressed={s.code === watch}
              aria-label={`${t("play.watch.title")}: ${s.name}`}
              className={cn("rounded-[8px] p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink", s.code === watch && "text-heart")}>
              <Eye size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-ghost mt-1 px-2 py-1.5 text-[13px]" onClick={() => setAll((v) => !v)} aria-expanded={all}>
        {all ? t("play.model.showFewer") : t("play.model.showAll", { n: sorted.length })}
      </button>
    </div>
  );
}

/** The watched finding: its call on a probability scale with the zones where the call changes, a short trail of the
 * last readings, and the lens's explanation. */
export function WatchCard({ code, onWatch, reading, bundle, dim }: {
  code: string; onWatch: (code: string) => void; reading: StatementReading[] | null; bundle: LightBundle | null; dim: boolean;
}) {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  const j = bundle ? bundle.statements.findIndex((s) => s.code === code) : -1;
  const s = reading?.find((r) => r.code === code) ?? null;
  const zones = bundle && j >= 0 ? callZones(bundle.conformal.fit, j) : null;
  const name = bundle?.statements[j]?.name ?? code;
  const f = findingFor(code);
  const trail = useRef<{ code: string; ps: number[] }>({ code, ps: [] });
  if (trail.current.code !== code) trail.current = { code, ps: [] };
  if (s && trail.current.ps.at(-1) !== s.p) trail.current.ps = [...trail.current.ps, s.p].slice(-7);
  const hint = (t as (k: string) => string)(`play.watch.hints.${code}`);
  const hasHint = hint !== `play.watch.hints.${code}`;
  const fit = bundle?.conformal.fit;

  // say it when the call changes, not on every reading
  const [said, setSaid] = useState("");
  const lastCall = useRef<string | null>(null);
  useEffect(() => {
    if (!s) return;
    if (lastCall.current !== null && lastCall.current !== s.call) setSaid(`${name}: ${t(CALL_KEY[s.call])}`);
    lastCall.current = s.call;
  }, [s, name, t]);
  useEffect(() => { lastCall.current = null; setSaid(""); }, [code]);

  return (
    <section className="panel border-[color:var(--heart-line)] p-5" aria-labelledby="play-watch">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="play-watch" className="font-display text-[15px] font-semibold text-ink">{t("play.watch.title")}</h2>
      </div>
      <div role="radiogroup" aria-label={t("play.watch.pick")} className="mt-3 flex flex-wrap gap-1.5"
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          const list = WATCHABLE.includes(code) ? WATCHABLE : [code, ...WATCHABLE];
          const next = list[(list.indexOf(code) + d + list.length) % list.length];
          onWatch(next);
          (e.currentTarget.querySelector(`[data-code="${CSS.escape(next)}"]`) as HTMLElement | null)?.focus();
        }}>
        {(WATCHABLE.includes(code) ? WATCHABLE : [code, ...WATCHABLE]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === code} tabIndex={c === code ? 0 : -1} data-code={c}
            onClick={() => onWatch(c)}
            className={cn("chip cursor-pointer font-mono text-[11.5px] hover:text-ink", c === code && "border-[color:var(--heart-line)] bg-heart-soft text-ink")}>
            {c}
          </button>
        ))}
      </div>

      <div className={cn("mt-4", dim && "opacity-60")}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[16px] font-semibold text-ink">{name}</span>
          {s && <CallChip call={s.call} />}
          {s && lens !== "me" && <span className="font-mono text-[13px] tabular-nums text-ink-2">{t("play.watch.p", { p: lens === "clinician" ? s.p.toFixed(4) : pct(s.p) })}</span>}
        </div>
        <p className="sr-only" role="status" aria-live="polite">{said}</p>

        {zones && (
          <figure className="mt-3">
            <figcaption className="label-mono mb-1.5">{t("play.watch.scale")}</figcaption>
            <div className="relative h-7">
              <div className="absolute inset-x-0 top-2.5 flex h-2 overflow-hidden rounded-full" aria-hidden>
                <div className="bg-unlikely-mark opacity-70" style={{ width: `${zones.lo * 100}%` }} />
                <div className="bg-unsure-mark opacity-70" style={{ width: `${(zones.hi - zones.lo) * 100}%` }} />
                <div className="flex-1 bg-likely-mark opacity-70" />
              </div>
              {trail.current.ps.slice(0, -1).map((p, i, arr) => (
                <span key={i} aria-hidden className="absolute top-2 h-3 w-3 -translate-x-1/2 rounded-full border border-surface bg-ink"
                  style={{ left: `${p * 100}%`, opacity: 0.12 + (0.3 * (i + 1)) / arr.length }} />
              ))}
              {s && (
                <span aria-hidden className="absolute top-0.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink shadow-1"
                  style={{ left: `${s.p * 100}%`, transition: "left var(--t) var(--ease-out)" }} />
              )}
            </div>
            <div className="mt-1 flex justify-between text-[11.5px] text-ink-3">
              <span>{t("reading.calls.unlikely")}</span><span>{t("reading.calls.cantTell")}</span><span>{t("reading.calls.likely")}</span>
            </div>
            {lens !== "me" && (
              <p className="mt-1 font-mono text-[11.5px] text-ink-3">
                {zones.lo === 0 ? t("play.watch.boundsOpen", { hi: p3(zones.hi) })
                  : zones.hi === 1 ? t("play.watch.boundsNoLikely", { lo: p3(zones.lo) })
                    : t("play.watch.bounds", { lo: p3(zones.lo), hi: p3(zones.hi) })}
              </p>
            )}
          </figure>
        )}

        {hasHint && (
          <p className="mt-3 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
            <span className="label-mono mr-2">{t("play.watch.tryLabel")}</span>{hint}
          </p>
        )}

        <div className="mt-3 text-[13.5px] leading-relaxed text-ink-2">
          <p className="label-mono mb-1">{t(`play.explain.${lens}` as Key)}</p>
          {lens === "me" && <p>{f ? f.me[lang] : t("play.explain.noEntry")}</p>}
          {lens === "learner" && <p>{f ? f.spot : t("play.explain.noEntry")}</p>}
          {lens === "clinician" && bundle && j >= 0 && fit && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[12px]">
              <dt className="text-ink-3">p</dt><dd className="tabular-nums text-ink">{s ? s.p.toFixed(4) : "–"}</dd>
              <dt className="text-ink-3">{t("reading.cutoff")}</dt><dd className="tabular-nums">{bundle.statements[j].threshold != null ? p3(bundle.statements[j].threshold as number) : "–"}</dd>
              <dt className="text-ink-3">q⁺ / q⁻</dt><dd className="tabular-nums">{fit.q_pos[j] == null ? "∞" : p3(fit.q_pos[j] as number)} / {fit.q_neg[j] == null ? "∞" : p3(fit.q_neg[j] as number)}</dd>
              <dt className="text-ink-3">n⁺ / n⁻</dt><dd className="tabular-nums">{fit.n_pos?.[j] ?? "–"} / {fit.n_neg?.[j] ?? "–"}</dd>
              <dt className="text-ink-3">{t("reading.testAuc")}</dt><dd className="tabular-nums">{auc(bundle.statements[j].test_auc)}</dd>
              {f && <><dt className="text-ink-3">{t("reading.criteria")}</dt><dd className="font-sans text-[12.5px] text-ink-2">{f.spot}</dd></>}
            </dl>
          )}
          {f && (
            <Link href={learnHref(code)} className="mt-2 inline-block text-[13px] font-medium text-ink-3 underline decoration-line underline-offset-2 hover:text-heart">
              {t("play.explain.learnMore")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export { callFromZones };
