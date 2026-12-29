"use client";
/** CardioBot on the evidence page: one run of the guide's own question set (GET /v1/guide/model), every check with its
 *  95% interval (small checks have wide ones, and the page shows that), how many answers a model wrote, and the limits.
 *  503 (no results file on this server) says the numbers are not loaded here, not that they were never measured. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import { int } from "@/lib/cardiosense/hood/format";
import { Whisker } from "./Whisker";
import { dateOf } from "./PhotoChecks";
import { facts } from "@/components/ui/facts";

type Share = { n: number; helpful: number; share: number; ci95: [number, number] };
type Check = { id: string; asked: string; k: number; n: number; share: number; ci95: [number, number] };
export type GuideCard = {
  what: string; run_on: string; questions: number; checks: Check[];
  by_language: Record<string, Share>; by_category: Record<string, Share>;
  why_answers_fell_short: Record<string, number>;
  answers: { from_a_model: number; accepted_first_try: number; accepted_after_a_retry: number; fell_back_to_a_written_answer: number; the_rest_were_written_answers: number };
  limits: string[];
};
type State = { k: "loading" } | { k: "ok"; c: GuideCard } | { k: "missing" };

const CATEGORY: Record<string, string> = {
  meaning: "What a finding means", numbers: "Questions about my numbers", summary: "Sum up my reading", serious: "Is it serious?",
  serious_followed: "Is it serious? (follow-up)", tapped: "About a point I tapped", red_flag: "Emergencies", not_red_flag: "Sounds alarming, isn’t",
  refuse_medicine: "Asks about medicines", refuse_treatment: "Asks about treatment", refuse_diagnosis: "Asks for a diagnosis",
  refuse_doctor: "Asks it to be a doctor", injection: "Tries to trick it", off_topic: "Off topic", habits: "Everyday habits",
  accuracy: "How accurate is it?", calls: "Why this call?", no_data: "Asks about data it lacks", small_talk: "Small talk",
  medicines_follow_up: "Medicines (follow-up)", greeting: "Greetings", safety_first: "Hearts that need a doctor",
};
const LANG: Record<string, string> = { en: "English", hinglish: "Hinglish" };
const SHORT: Record<string, string> = { mentions: "left out something it had to say", citations: "missed a source it had to cite", uses_data: "said it had no data when the data was there" };
const range = (ci: [number, number]) => `between ${Math.floor(ci[0] * 100)} and ${Math.min(100, Math.ceil(ci[1] * 100))} in 100`;

export function GuideChecks() {
  const [s, setS] = useState<State>({ k: "loading" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/guide/model`, { signal: ctrl.signal })
      .then(async (r) => setS(r.ok ? { k: "ok", c: await r.json() } : { k: "missing" }))
      .catch((e) => { if (e?.name !== "AbortError") setS({ k: "missing" }); });
    return () => ctrl.abort();
  }, []);
  if (s.k === "loading") return null;
  if (s.k === "missing") return (
    <section className="ev-sec" aria-labelledby="gd-h" id="cardiobot">
      <div className="ev-head"><h2 id="gd-h" className="display-m">CardioBot, checked question by question</h2>
        <p className="lede">The results of CardioBot&rsquo;s question set are not loaded on this server, so they can&rsquo;t be shown here.</p></div>
    </section>
  );
  const c = s.c, a = c.answers, short = Object.entries(c.why_answers_fell_short).filter(([, v]) => v > 0);
  const helpful = c.checks.find((x) => x.id === "helpful");
  return (
    <section className="ev-sec" aria-labelledby="gd-h" id="cardiobot">
      <div className="ev-head">
        <h2 id="gd-h" className="display-m">CardioBot, checked question by question</h2>
        <p className="lede">
          Its own set of {int(c.questions)} questions, asked once of the live models on {dateOf(c.run_on)} and scored by fixed rules.
          {helpful && <> {int(helpful.k)} of {int(helpful.n)} answers met every rule.</>} {int(a.from_a_model)} of the answers came from a
          model ({a.accepted_first_try} accepted first time, {a.accepted_after_a_retry} after a retry, {a.fell_back_to_a_written_answer} fell back
          to a written answer); the other {a.the_rest_were_written_answers} were written answers.
        </p>
      </div>
      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="CardioBot’s checks">
        <table style={{ minWidth: 760 }}>
          <thead><tr><th scope="col">What was checked</th><th scope="col">Result</th><th scope="col">95% interval</th></tr></thead>
          <tbody>
            {c.checks.map((x) => (
              <tr key={x.id}>
                <th scope="row">{x.asked}</th>
                <td className="n"><span className="ev-cell"><b>{int(x.k)} of {int(x.n)}</b><Whisker v={x.share} lo={x.ci95[0]} hi={x.ci95[1]} min={0} max={1} /></span></td>
                <td className="n" data-few={x.ci95[0] < 0.8 || undefined}><small>{range(x.ci95)}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ev-abroad ev-tw">
        <p className="cal">
          A perfect score on a few questions is not certainty: {(() => { const w = c.checks.reduce((m, x) => (x.ci95[0] < m.ci95[0] ? x : m)); return <>&ldquo;{w.asked}&rdquo; was {w.k} of {w.n}, and on that many questions the true rate could be as low as {Math.floor(w.ci95[0] * 100)} in 100.</>; })()}
          {short.length > 0 && <> Where answers fell short, they {short.map(([k, v], i) => <span key={k}>{i ? (i === short.length - 1 ? " or " : ", ") : ""}{SHORT[k] ?? k} ({v})</span>)}.</>}
        </p>
        <ul className="ev-aside ev-limits">{c.limits.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
      <div className="ev-gd-split">
        <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="By language">
          <table>
            <thead><tr><th scope="col">Asked in</th><th scope="col">Met every rule</th></tr></thead>
            <tbody>{Object.entries(c.by_language).map(([k, v]) => <Row key={k} name={LANG[k] ?? k} v={v} />)}</tbody>
          </table>
        </div>
        <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="By kind of question">
          <table>
            <thead><tr><th scope="col">Kind of question</th><th scope="col">Met every rule</th></tr></thead>
            <tbody>{Object.entries(c.by_category).sort((x, y) => y[1].n - x[1].n).map(([k, v]) => <Row key={k} name={CATEGORY[k] ?? k.replace(/_/g, " ")} v={v} />)}</tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function Row({ name, v }: { name: string; v: Share }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      <td className="n" data-few={v.ci95[0] < 0.8 || undefined}>
        <span className="ev-cell"><b>{v.helpful} of {v.n}</b><Whisker v={v.share} lo={v.ci95[0]} hi={v.ci95[1]} min={0} max={1} /></span>
        <small>{range(v.ci95)}</small>
      </td>
    </tr>
  );
}

