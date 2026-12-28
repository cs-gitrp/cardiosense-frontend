"use client";
/** The open research desk: every experiment from the backend's register, each read in the order it happened (the
 *  question, the rule fixed before any data with the file it is quoted from, then what came out, whether it is in the
 *  product, and its figures as served), failures as prominent as the rest; then the whole lab notebook. Live from
 *  GET /v1/research, or the copy made when the page was built, and it says which. */
import "@/components/hood/rooms.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { Part } from "@/components/system/Part";
import { Markdown } from "@/components/system/Markdown";
import { PROTOCOL } from "@/lib/cardiosense/hood/research";
import { STATUS, day, entriesOf, entryOf, figure, figuresOf, useDesk, type Experiment, type Worked } from "@/lib/cardiosense/hood/desk";
import type { Entry } from "@/lib/cardiosense/hood/research";

/** Tables inside rendered Markdown scroll sideways on phones: make each scrolling box reachable by keyboard. */
function useFocusableScrollers() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>(".overflow-x-auto").forEach((el) => {
      el.tabIndex = 0;
    });
  });
  return ref;
}

type Show = "all" | Worked;
const SHOW: [Show, string][] = [["all", "All"], ["yes", "Worked"], ["partly", "Partly"], ["no", "Did not work"], ["open", "Still being measured"]];

/** A result line may set words in **bold**; everything else in it is plain text. */
const bold = (s: string) => s.split(/\*\*(.+?)\*\*/).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x));

function Card({ e, entry }: { e: Experiment; entry?: Entry }) {
  const st = STATUS[e.status] ?? { word: e.status, worked: "open" as const };
  // a figure is a number: a newer server may also send a true or false, which means nothing beside its label
  const figs = figuresOf(e.numbers);
  return (
    <article className="rs-one" data-worked={st.worked} aria-labelledby={`card-${e.id}`}>
      <div className="rs-when">
        <Lock className="rs-seal" size={18} strokeWidth={1.7} aria-hidden />
        <span>Rule written <time dateTime={e.rule_written}>{day(e.rule_written)}</time>, before the answer</span>
      </div>
      <div className="rs-ask">
        <h2 id={`card-${e.id}`} className="title-sub">{e.question}</h2>
        <blockquote className="rs-rule"><p>{e.rule}</p><footer>As written in <code>{e.rule_source}</code></footer></blockquote>
        {e.arm && <p className="rs-arm">{e.arm}</p>}
      </div>
      <div className="rs-came">
        <p className="rs-verdict">{st.word}</p>
        {e.ships != null && <p className="rs-ships" data-ships={e.ships || undefined}>{e.ships ? "In the product" : "Not in the product"}</p>}
        <p>{bold(e.result)}</p>
        {figs.length > 0 && (
          <dl className="rs-figs">
            {figs.map(({ label, text, bar }) => (
              <div key={label}><dt>{label}</dt><dd>{text}{bar && <span className="rs-bar">bar {bar}</span>}</dd></div>
            ))}
          </dl>
        )}
        {(e.results_file || entry || e.findings_note) && (
          <div className="rs-from">
            {e.results_file && <p>Figures read from <code>{e.results_file}</code></p>}
            {entry ? (
              <details className="rs-more"><summary>Read the log entry</summary><div className="rs-md"><Markdown source={entry.body} /></div></details>
            ) : e.findings_note ? <p>No log entry to link to yet: {e.findings_note}.</p> : null}
          </div>
        )}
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
      <h2 id="guess-h" className="display-m">{e.question}</h2>
      <p className="lede">The rule: {e.rule} What do you expect?</p>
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
  const ref = useFocusableScrollers();
  const { desk, live } = useDesk();
  const entries = useMemo(() => entriesOf(desk), [desk]);
  const [show, setShow] = useState<Show>("all");
  const xs = useMemo(() => [...desk.experiments].sort((a, b) => b.rule_written.localeCompare(a.rule_written)), [desk]);
  const count = (w: Show) => (w === "all" ? xs.length : xs.filter((e) => STATUS[e.status]?.worked === w).length);
  const shown = show === "all" ? xs : xs.filter((e) => STATUS[e.status]?.worked === show);
  return (
    <div ref={ref} className="hr">
      <header className="dm-open">
        <h1 className="display-l">The rule comes before the result</h1>
        <div>
          <p className="lede">
            Every experiment, with the rule we wrote before we saw its answer, and what happened. {count("no")} of {count("all")} did not
            work, and they stay here as prominently as the rest.
          </p>
          <p className="hr-note" data-testid="desk-source">
            {live ? `Live from the research log at ${desk.commit ?? "an unknown commit"}.` : `From the copy made when this page was built (${desk.commit ?? "unknown commit"}); the live log could not be reached.`}{" "}
            {desk.how_this_is_made}
          </p>
        </div>
      </header>

      <Guess e={xs.find((e) => e.id === "wander-training")} />

      <section aria-labelledby="desk-h">
        <h2 id="desk-h" className="sr-only">Experiments</h2>
        <div className="rs-filter" role="radiogroup" aria-label="Show">
          {SHOW.filter(([k]) => k === show || count(k) > 0).map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={show === k} onClick={() => setShow(k)}>{name} <span>{count(k)}</span></button>)}
        </div>
        <div className="rs-book">{shown.map((e) => <Part key={e.id} name={`“${e.question}”`}><Card e={e} entry={entryOf(e, entries)} /></Part>)}</div>
      </section>

      <section aria-labelledby="log-h">
        <div className="hr-two"><h2 id="log-h" className="display-m">The whole lab notebook</h2><p className="lede">Every entry of the research log, newest first: {entries.length} of them, including the ones no card above summarises.</p></div>
        <ul className="rs-log" data-testid="log">
          {entries.map((e) => (
            <li key={`${e.date}-${e.title}`}><details><summary><span>{e.date}</span><b>{e.title}</b></summary><div className="rs-md"><Markdown source={e.body} /></div></details></li>
          ))}
          <li><details><summary><span /><b>Paper 1 pilot protocol, as pre-registered</b></summary><div className="rs-md"><Markdown source={PROTOCOL} /></div></details></li>
        </ul>
      </section>
    </div>
  );
}
