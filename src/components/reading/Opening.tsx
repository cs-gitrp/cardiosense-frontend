"use client";
/** A reading opens with its answer: the finding in large type, what it means, how many findings were likely, couldn't be
 *  told or were unlikely, and the recording's own heart beating beside it at its own rate. */
import { useMemo, useRef } from "react";
import { buildSee, lostBeats } from "@/lib/see";
import { answerOf } from "@/lib/cardiosense/answer";
import { findingFor } from "@/lib/cardiosense/findings";
import { pct } from "@/lib/cardiosense/reading";
import { fullyMeasured, howSure } from "@/lib/cardiosense/words";
import type { Analysis } from "@/lib/cardiosense/types";
import { createBeatClock } from "@/components/see/clock";
import { useReducedMotion } from "@/components/see/hooks";
import { said, seeToday, unchecked, unsettled } from "@/lib/cardiosense/safety";
import { Hand } from "lucide-react";
import { Now } from "./Now";
import { Today } from "./Today";
import { HeartStage } from "@/components/heart/HeartStage";
import { useHeartbeat } from "@/components/heart/useHeartbeat";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";

export function Opening({ a, title, demo = false, badge, actions, children }: {
  a: Analysis; title: string; /** a labelled test recording: the title is what its cardiologists reported */ demo?: boolean; badge?: React.ReactNode; actions?: React.ReactNode; /** what was read, by which model */ children?: React.ReactNode;
}) {
  const t = useT(), lens = useLens(), lang = useLang();
  const ans = useMemo(() => answerOf(a.diagnosis, a.safety, lostBeats(a)), [a]);
  const today = seeToday(a.diagnosis, a.safety), says = unsettled(a.diagnosis, a.safety)?.says, kid = a.safety?.child, count = unchecked(a.safety), doubted = (a.measurements.check ?? []).includes("heart_rate_bpm");
  const see = useMemo(() => buildSee(a), [a]);
  const f = ans.lead ? findingFor(ans.lead.code) : null;
  const line = ans.kind === "unsettled" && says ? said(says, lang) : ans.kind === "child" && kid?.en ? said(kid, lang) : ans.line ?? (ans.kind === "refused" ? t("reading.noneRefused") : ans.kind === "unavailable" ? t("reading.noneNoModel") : f && lens !== "clinician" ? f.me[lang] : null);
  const sure = ans.lead ? howSure(ans.lead, fullyMeasured(a.diagnosis)) : null;
  const c = ans.counts, shown = c.likely + c.possible + c.cantTell + c.unlikely > 0;
  return (
    <header className="rd-open" data-kind={ans.kind}>
      <div className="rd-say">
        {badge}
        {ans.kind !== "today" && <Today items={today} />}
        <p className="kick">{ans.kick}</p>
        <h1 className={ans.head.length > 34 || (f && (f.care === "soon" || f.care === "urgent")) ? "display-l rd-long" : "display-l"}>{ans.head}</h1>
        {demo ? <p className="rd-file">Its cardiologists reported: <b>{title.charAt(0).toLowerCase() + title.slice(1)}</b></p> : title !== ans.head && <p className="rd-file">{title}</p>}
        {lens === "clinician" && ans.lead && <p className="rd-prob font-mono">{ans.lead.code} {pct(ans.lead.probability, 1)}{ans.lead.threshold != null && `, cut-off ${pct(ans.lead.threshold, 1)}`}</p>}
        {ans.kind === "today" && <Today items={today} headed={false} />}
        {line && <p className="lede">{line}{ans.kind === "traced" && <> <a href="#see-ladder">See them one by one</a></>}</p>}
        {ans.lost && <p className="unset-and" data-testid="lost-too"><b>{ans.lost.head}</b> {ans.lost.line} <a href="#see-ladder">See them one by one</a></p>}
        {ans.unsettled.length > 0 && (
          <>
            {(ans.kind === "likely" || ans.kind === "traced") && <p className="unset-and"><b>And {ans.unsettled.length === 1 ? "one thing" : "something"} it can&rsquo;t settle.</b> {says ? said(says, lang) : "Show it to a doctor."}</p>}
            <ul className="unset" data-testid="unsettled">
              {ans.unsettled.map((f) => <li key={f.code}><i aria-hidden />{f.name}<span>{lens === "clinician" ? <>{pct(f.probability, 1)}, cut-off {pct(f.threshold, 1)}</> : "can\u2019t tell"}</span></li>)}
            </ul>
            <p>{ans.unsettled.length === 1 ? "It is" : "They are"} above our own cut-off, but not by enough to call likely. <a href="#findings">All the findings</a></p>
          </>
        )}
        {sure && <p className="rd-sure">{sure}</p>}
        {ans.also.length > 0 && <p className="rd-also">Also likely: {ans.also.map((s) => s.name).join(", ")}.</p>}
        {ans.possible.length > 0 && <p className="rd-also">Possible, but weaker: {ans.possible.map((s) => s.name).join(", ")}. <a href="#findings">Why weaker</a></p>}
        <Now />
        {count && <p className="now-count" data-testid="count-pulse"><Hand size={17} aria-hidden /><span>{said(count.says, lang)}{count.source && <> <small>(<a href={count.source.url} target="_blank" rel="noopener noreferrer">{count.source.name}</a>)</small></>}</span></p>}
        {shown && (
          <dl className="rd-counts">
            {([["likely", c.likely], ...(c.possible ? [["possible", c.possible] as const] : []), ["cantTell", c.cantTell], ["unlikely", c.unlikely]] as const).map(([k, n]) => (
              <div key={k} data-call={k}><dd>{n}</dd><dt><i aria-hidden />{k === "possible" ? "Possible" : t(`reading.calls.${k}`)}</dt></div>
            ))}
          </dl>
        )}
        {actions && <div className="rd-actions">{actions}</div>}
      </div>
      {/* a heart and a rate drawn from a signal too poor to read would mislead */}
      {see.ok && ans.kind !== "refused" && ans.kind !== "child" && <Beating a={a} see={see} doubted={doubted} />}
      <div className="rd-status">{children}</div>
    </header>
  );
}

function Beating({ a, see, doubted }: { a: Analysis; /** the measured rate is in doubt: the heart may beat, but no number is printed */ doubted: boolean; see: Extract<ReturnType<typeof buildSee>, { ok: true }> }) {
  const t = useT(), reduced = useReducedMotion(), box = useRef<HTMLDivElement>(null), num = useRef<HTMLParagraphElement>(null);
  const clock = useMemo(() => createBeatClock(-see.mb.preMs, see.mb.postMs, reduced ? 0 : -see.mb.preMs), [see, reduced]);
  // where beats go missing, the usual gap between two beats leaves the pauses out: count them over the whole recording
  const bpm = lostBeats(a)?.rate ?? (a.measurements.ok ? a.measurements.heart_rate_bpm ?? see.rhythm.rateBpm : see.rhythm.rateBpm);
  const rr = bpm ? 60000 / bpm : 900;
  const onBeat = useRef(() => { const el = num.current; if (!el) return; el.classList.remove("lub"); void el.offsetWidth; el.classList.add("lub"); });
  useHeartbeat(clock, rr, !reduced, box, onBeat.current);
  return (
    <div className="rd-heart" ref={box}>
      <HeartStage size={1.22} data={see} clock={clock} label={`${t("see.heart.label")} ${doubted ? "" : `It beats ${bpm ? Math.round(bpm) : "about 67"} times a minute. `}Drag or use the arrow keys to turn it.`} />
      {bpm && !doubted ? <p className="rd-bpm" ref={num}><b>{Math.round(bpm)}</b> beats a minute</p> : null}
      <p className="rd-note">A drawn heart beating on this recording&rsquo;s timings, not a picture of anyone&rsquo;s. The coral line is its real electricity. Turn it.</p>
    </div>
  );
}
