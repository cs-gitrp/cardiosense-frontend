"use client";
/** The open research desk: every experiment from the backend's register, each read in the order it happened (the
 *  question, the rule fixed before any data with the file it is quoted from, then what came out, whether it is in
 *  CardioSense, and its figures as served, each beside the bar it had to meet). Live from GET /v1/research, or the copy
 *  made when the page was built, and it says which. */
import "@/components/hood/rooms.css";
import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { Part } from "@/components/system/Part";
import { curly } from "@/lib/curly";
import { useLens } from "@/lib/prefs/useLens";
import { STATUS, day, figure, figuresOf, useDesk, type Experiment } from "@/lib/cardiosense/hood/desk";

type Show = "all" | "in" | "out";
const SHOW: [Show, string][] = [["all", "All"], ["in", "In CardioSense"], ["out", "Decided against"]];
const where = (e: Experiment) => (e.ships ? "in" : "out");

/** A result line may set words in **bold**; everything else in it is plain text. */
const bold = (s: string) => curly(s).split(/\*\*(.+?)\*\*/).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x));

function Card({ e }: { e: Experiment }) {
  // a figure is a number: a newer server may also send a true or false, which means nothing beside its label
  const figs = figuresOf(e.numbers);
  return (
    <article className="rs-one" data-where={where(e)} aria-labelledby={`card-${e.id}`}>
      <div className="rs-when">
        <Lock className="rs-seal" size={18} strokeWidth={1.7} aria-hidden />
        <span>Rule written <time dateTime={e.rule_written}>{day(e.rule_written)}</time>, before the answer</span>
      </div>
      <div className="rs-ask">
        <h2 id={`card-${e.id}`} className="title-sub">{curly(e.question)}</h2>
        <blockquote className="rs-rule"><p>{curly(e.rule)}</p></blockquote>
      </div>
      <div className="rs-came">
        <p className="rs-verdict">{e.ships ? "In CardioSense" : "Decided against"}</p>
        <p>{bold(e.result)}</p>
        {figs.length > 0 && (
          <dl className="rs-figs">
            {figs.map(({ label, text, bar }) => (
              <div key={label}><dt>{curly(label)}</dt><dd>{text}{bar && <span className="rs-bar">bar {bar}</span>}</dd></div>
            ))}
          </dl>
        )}
        <details className="rs-from">
          <summary>Where this is written</summary>
          <p>The rule: <code>{e.rule_source}</code></p>
          {e.results_file && <p>The figures: <code>{e.results_file}</code></p>}
        </details>
      </div>
    </article>
  );
}

/** Before the notebook: be the researcher for one question. The rule is fixed; say what you expect; then the real result.
 *  Every number is the register's (wander-training's figures); without them the game is left out rather than made up. */
function Guess({ e }: { e: Experiment | undefined }) {
  const [said, setSaid] = useState<"yes" | "no" | null>(null);
  const n = e?.numbers ?? {};
  const v = (k: string) => n[k]?.value ?? null;
  const clean = v("served model, clean recordings"), cleanW = v("wander-trained model, clean recordings");
  const heavy = v("served model, heaviest wander"), heavyW = v("wander-trained model, heaviest wander");
  if (!e || clean == null || cleanW == null || heavy == null || heavyW == null) return null;
  const lost = clean - cleanW, worked = STATUS[e.status]?.worked === "yes";
  // the loss on clean recordings, on a scale from zero (the rule allowed none) to 0.01: bars start at zero
  const got = `${Math.max(1, Math.min(100, (lost / 0.01) * 100))}%`;
  return (
    <section className="rs-guess" data-open={said ? "" : undefined} aria-labelledby="guess-h">
      <p className="kick">Try one yourself</p>
      <h2 id="guess-h" className="display-m">{curly(e.question)}</h2>
      <p className="lede">The rule: {curly(e.rule)} What do you expect?</p>
      <div className="rs-say" role="group" aria-label="Your guess">
        <button type="button" className="btn-secondary" aria-pressed={said === "yes"} onClick={() => setSaid("yes")}>It was adopted</button>
        <button type="button" className="btn-secondary" aria-pressed={said === "no"} onClick={() => setSaid("no")}>It was not</button>
      </div>
      <div className="rs-scale" aria-hidden style={{ ["--got" as string]: got }}>
        <i data-rule /><i data-got /><span data-rule>the rule: no loss</span><span data-got>what it lost: {figure(lost)}</span>
      </div>
      <p className="rs-told" aria-live="polite">
        {said && <>{(said === "yes") === worked ? "Right. " : ""}{worked ? "It was adopted." : "It was not adopted."} On heavy wander it held {figure(heavyW)} where the served model fell to {figure(heavy)}, but on clean recordings it lost {figure(lost)} ({figure(clean)} to {figure(cleanW)}), and the rule allowed no loss at all.</>}
      </p>
    </section>
  );
}

export default function Research() {
  const { desk, live } = useDesk(), at = useLens() === "clinician" && desk.commit ? ` at ${desk.commit}` : "";
  const [show, setShow] = useState<Show>("all");
  // an experiment still running has no answer to show yet
  const xs = useMemo(() => desk.experiments.filter((e) => e.status !== "running").sort((a, b) => b.rule_written.localeCompare(a.rule_written)), [desk]);
  const count = (w: Show) => (w === "all" ? xs.length : xs.filter((e) => where(e) === w).length);
  const shown = show === "all" ? xs : xs.filter((e) => where(e) === show);
  return (
    <div className="hr">
      <header className="dm-open">
        <h1 className="display-l">The rule comes before the result</h1>
        <div>
          <p className="lede">
            Each idea is measured against a rule written down before anyone saw the answer. {count("in")} of the {count("all")} here made
            it into CardioSense. The other {count("out")} were left out, and you can see why.
          </p>
          <p className="hr-note" data-testid="desk-source">
            {live ? `Live from the research log${at}.` : `From the copy of the research log kept with this page${at}.`}{" "}
            The rule is quoted from the plan written before each result, and every number is read from its result file.
          </p>
        </div>
      </header>

      <Guess e={xs.find((e) => e.id === "wander-training")} />

      <section aria-labelledby="desk-h">
        <h2 id="desk-h" className="sr-only">Experiments</h2>
        <div className="rs-filter" role="radiogroup" aria-label="Show">
          {SHOW.filter(([k]) => k === show || count(k) > 0).map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={show === k} onClick={() => setShow(k)}>{name} <span>{count(k)}</span></button>)}
        </div>
        <div className="rs-book">{shown.map((e) => <Part key={e.id} name={`“${curly(e.question)}”`}><Card e={e} /></Part>)}</div>
      </section>
    </div>
  );
}
