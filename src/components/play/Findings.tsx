"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { aboutFinding, findingFor } from "@/lib/cardiosense/findings";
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
    <div className="pg-top" data-dim={dim ? "" : undefined}>
      <h3>{t("play.model.top")}</h3>
      {lens === "me" && <p>{t("play.model.topMe")}</p>}
      <ul aria-label={t("play.model.top")}>
        {shown.map((s) => (
          <li key={s.code} data-on={s.code === watch ? "" : undefined}>
            <div className="min-w-0 flex-1">
              <span className="pg-name">{s.name}</span>
              {lens === "clinician" && <span className="ml-2 font-mono text-xs text-ink-3">{s.code}</span>}
              {lens !== "me" && (
                <div className="mt-1 flex items-center gap-2">
                  <div className="relative h-1.5 flex-1 rounded-full bg-surface-3" aria-hidden>
                    <div className={cn("absolute inset-y-0 left-0 rounded-full", DOT[s.call])} style={{ width: `${Math.max(1.5, s.p * 100)}%` }} />
                    {s.threshold != null && <div className="absolute -bottom-1 -top-1 w-px bg-ink/60" style={{ left: `${s.threshold * 100}%` }} />}
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono text-xs tabular-nums text-ink-2">{lens === "clinician" ? p3(s.p) : pct(s.p)}</span>
                </div>
              )}
            </div>
            <CallChip call={s.call} />
            <button type="button" onClick={() => onWatch(s.code)} aria-pressed={s.code === watch}
              aria-label={`${t("play.watch.title")}: ${s.name}`}
              className="pg-watch">
              {s.code === watch ? "Watching" : "Watch"}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="pen-link mt-4" onClick={() => setAll((v) => !v)} aria-expanded={all}>
        {all ? t("play.model.showFewer") : t("play.model.showAll", { n: sorted.length })}
      </button>
    </div>
  );
}

/** The watched finding: its call on a probability scale with the zones where the call changes, a short trail of the
 * last readings, and the lens's explanation. */
export function WatchCard({ code, onWatch, reading, bundle, dim, status }: {
  code: string; onWatch: (code: string) => void; reading: StatementReading[] | null; bundle: LightBundle | null; dim: boolean;
  /** Shown in place of the call while there is none: loading, failed, first reading. */
  status?: React.ReactNode;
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
    <section className="pg-line" aria-labelledby="play-watch">
      <h2 id="play-watch" className="sr-only">{t("play.watch.title")}</h2>
      <div className="pg-verdict" data-dim={dim ? "" : undefined}>
        <div className="pg-said" data-call={s?.call}>
          <span className="pg-what">{name}</span>
          {s && <CallChip call={s.call} />}
          {dim && <a className="pg-beyond" href="#beyond">Beyond real ECGs: see why</a>}
          {s && lens !== "me" && <span className="pg-p">{t("play.watch.p", { p: lens === "clinician" ? s.p.toFixed(4) : pct(s.p) })}</span>}
        </div>
        <p className="sr-only" role="status" aria-live="polite">{said}</p>
        {status}

        {zones && (
          <figure className="pg-scale">
            <figcaption className="sr-only">{t("play.watch.scale")}</figcaption>
            <div className="pg-track">
              {(["unlikely", "can't tell", "likely"] as const).map((c) => {
                const a = c === "unlikely" ? 0 : c === "likely" ? zones.hi : zones.lo, z = c === "unlikely" ? zones.lo : c === "likely" ? 1 : zones.hi;
                return z - a > 0.0005 ? <div key={c} data-call={c} data-on={s?.call === c ? "" : undefined} style={{ left: `${a * 100}%`, width: `${(z - a) * 100}%` }}><span data-tight={z - a < 0.09 ? "" : undefined}>{t(CALL_KEY[c])}</span></div> : null;
              })}
              {trail.current.ps.slice(0, -1).map((p, i, arr) => (
                <span key={i} aria-hidden className="pg-trail"
                  style={{ left: `${p * 100}%`, opacity: 0.12 + (0.3 * (i + 1)) / arr.length }} />
              ))}
              {s && (
                <span aria-hidden className="pg-now" style={{ left: `${s.p * 100}%` }} />
              )}
            </div>
            {lens !== "me" && (
              <p className="pg-bounds">
                {zones.lo === 0 ? t("play.watch.boundsOpen", { hi: p3(zones.hi) })
                  : zones.hi === 1 ? t("play.watch.boundsNoLikely", { lo: p3(zones.lo) })
                    : t("play.watch.bounds", { lo: p3(zones.lo), hi: p3(zones.hi) })}
              </p>
            )}
          </figure>
        )}

      <div role="radiogroup" aria-label={t("play.watch.pick")} className="pg-codes"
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
            title={bundle?.statements.find((x) => x.code === c)?.name}>
            {c.replace(/_$/, "")}
          </button>
        ))}
      </div>

        {hasHint && (
          <p className="pg-try"><b>{t("play.watch.tryLabel")}</b> <span>{hint}</span></p>
        )}

        <div className="pg-means">
          <p className="pg-means-h">{t(`play.explain.${lens}` as Key)}</p>
          {lens === "me" && <p>{f ? aboutFinding(f, lang) : t("play.explain.noEntry")}</p>}
          {lens === "learner" && <p>{f ? f.spot : t("play.explain.noEntry")}</p>}
          {lens === "clinician" && bundle && j >= 0 && fit && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-sm">
              <dt className="text-ink-3">p</dt><dd className="tabular-nums text-ink">{s ? s.p.toFixed(4) : "–"}</dd>
              <dt className="text-ink-3">{t("reading.cutoff")}</dt><dd className="tabular-nums">{bundle.statements[j].threshold != null ? p3(bundle.statements[j].threshold as number) : "–"}</dd>
              <dt className="text-ink-3">q⁺ / q⁻</dt><dd className="tabular-nums">{fit.q_pos[j] == null ? "∞" : p3(fit.q_pos[j] as number)} / {fit.q_neg[j] == null ? "∞" : p3(fit.q_neg[j] as number)}</dd>
              <dt className="text-ink-3">n⁺ / n⁻</dt><dd className="tabular-nums">{fit.n_pos?.[j] ?? "–"} / {fit.n_neg?.[j] ?? "–"}</dd>
              <dt className="text-ink-3">{t("reading.testAuc")}</dt><dd className="tabular-nums">{auc(bundle.statements[j].test_auc)}</dd>
              {f && <><dt className="text-ink-3">{t("reading.criteria")}</dt><dd className="font-sans text-sm text-ink-2">{f.spot}</dd></>}
            </dl>
          )}
          {f && (
            <Link href={learnHref(code)} className="pen-link">
              {t("play.explain.learnMore")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export { callFromZones };
