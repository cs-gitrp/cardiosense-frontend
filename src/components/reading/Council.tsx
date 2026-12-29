"use client";
/** The council: three readers of one ECG, and what their agreement is worth. The deep model looks at the whole pattern,
 *  the second reader at measurements it can name, the third is the textbook. Agreement comes first, then the reasons, then
 *  the votes. It never changes a call: it says how sure to be. The two models learned from the same ECGs, and the page
 *  says so. Without a council (short, partial or photographed recordings, older saves) the textbook comparison stays. */
import "./council.css";
import { useState } from "react";
import type { Criteria, Statement } from "@/lib/cardiosense/types";
import { callWord } from "@/lib/cardiosense/words";
import type { Council as CouncilData, CouncilFinding, CouncilReason } from "@/lib/cardiosense/council/types";
import { useLens } from "@/lib/prefs/useLens";
import { TwoReaders } from "./Criteria";
import { facts } from "@/components/ui/facts";

type Vote = "yes" | "no" | "none";
const voteOf = (call: string | null | undefined): Vote => (call === "likely" ? "yes" : call === "unlikely" ? "no" : "none");
const num = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : String(Number(v.toFixed(2)))).replace("-", "−");

/** The three votes on a finding, in seating order. */
export function seats(f: CouncilFinding): { who: string; what: string; vote: Vote }[] {
  return [
    { who: "The model", what: "the whole pattern", vote: voteOf(f.model.call) },
    { who: "The second reader", what: "its measurements", vote: voteOf(f.classical.call) },
    { who: "The textbook", what: "published rules", vote: voteOf(f.rules.call) },
  ];
}

/** Where this ECG's value stands against the middle 90% of normal ECGs. */
export function ruler(r: Pick<CouncilReason, "value" | "usual">): { from: number; to: number; at: number } | null {
  if (!r.usual || r.value == null || !Number.isFinite(r.value)) return null;   // nothing to place when it could not be measured
  const v = r.value;
  const [a, b] = r.usual, lo = Math.min(a, v), hi = Math.max(b, v), pad = (hi - lo || 1) * 0.12, x = (v: number) => ((v - lo + pad) / (hi - lo + 2 * pad)) * 100;
  return { from: x(a), to: x(b), at: x(v) };
}

function Reason({ r }: { r: CouncilReason }) {
  const g = ruler(r), unit = r.unit ? ` ${r.unit}` : "";
  return (
    <li>
      <p><b>{r.words}</b> <span>{r.value != null && Number.isFinite(r.value) ? `${num(r.value)}${unit}` : "none measurable"}</span></p>
      {g && <i className="cn-rule" aria-hidden><u style={{ left: `${g.from}%`, width: `${Math.max(1.5, g.to - g.from)}%` }} /><b style={{ left: `${g.at}%` }} /></i>}
      <small>{r.effect === "lowered" ? "Speaks against it. " : ""}{r.usual ? (r.usual[0] === r.usual[1] ? `Normal ECGs here: ${num(r.usual[0])}${unit}` : `Normal ECGs here: ${num(r.usual[0])} to ${num(r.usual[1])}${unit}`) : ""}</small>
    </li>
  );
}

function headline(f: CouncilFinding, word: string): string {
  const { yes, no, none } = f.votes;
  if (f.agreement === "disagree") return "The readers disagree";
  if (f.agreement === "agree" && word === "possible") return "They agree, and it still stays “possible”";
  if (yes === 3 || no === 3) return "All three agree";
  return none === 1 ? "Two agree, one has no vote" : "They agree";
}

function Finding({ f, statement, all }: { f: CouncilFinding; statement?: Statement; all: boolean }) {
  const word = (statement && callWord(statement)) ?? f.model.call ?? "can't tell", m = f.meaning, reasons = f.classical.reasons.slice(0, all ? 3 : 1);
  const right = m ? Math.round(m.model_right * 100) : null;
  return (
    <article className="cn-one" data-split={f.agreement === "disagree" || undefined}>
      <div className="cn-name">
        <h4 className="title-sub">{f.name}</h4>
        <p>{headline(f, word)}</p>
      </div>
      <ul className="cn-seats">
        {seats(f).map((s, i) => (
          <li key={s.who} data-vote={s.vote} style={{ ["--i" as string]: i }}>
            <i aria-hidden />
            <b>{s.who}</b><small>{s.vote === "yes" ? (i === 0 ? word : "yes") : s.vote === "no" ? (i === 0 ? "unlikely" : "no") : "no vote"}, from {s.what}</small>
          </li>
        ))}
      </ul>
      {reasons.length > 0 && <div className="cn-why"><p>{all ? "What moved the second reader most" : "The second reader’s main reason"}</p><ul>{reasons.map((r) => <Reason key={r.measurement} r={r} />)}</ul></div>}
      {right != null && m && (
        <p className="cn-worth cal">
          When the readers stood like this, the model&rsquo;s “{f.model.call}” was right {right} times in 100{all && <> (95% CI {Math.round(m.ci95[0] * 100)} to {Math.round(m.ci95[1] * 100)}, {m.calls.toLocaleString("en-US")} calls, {m.scope === "this finding" ? "this finding only" : "over all findings"})</>}.
        </p>
      )}
    </article>
  );
}

export function Council({ council: c, statements, criteria }: { council?: CouncilData | null; statements: Statement[]; criteria?: Criteria | null }) {
  const lens = useLens(), [open, setOpen] = useState(false);
  if (!c?.available) return <><TwoReaders criteria={criteria} statements={statements} />{c?.reason && <p className="cn-quiet">The council of three readers did not sit: {c.reason}</p>}</>;
  const by = new Map(c.findings.map((f) => [f.code, f])), st = new Map(statements.map((s) => [s.code, s]));
  const pick = (codes: string[]) => codes.map((x) => by.get(x)).filter(Boolean) as CouncilFinding[];
  const split = pick(c.summary.disagree), agree = pick(c.summary.agree_present), lead = [...split, ...agree], s = c.summary;
  const rest = c.findings.filter((f) => f.agreement);
  return (
    <section className="cn" aria-labelledby="council-h">
      <div className="cn-head">
        <h3 id="council-h" className="display-m">{split.length ? "Three readers, and they don’t all agree" : "Three readers, one ECG"}</h3>
        <p>One looks at the whole pattern, one at measurements it can name, and one is the textbook. Where they agree, the reading was right more often; where they don&rsquo;t, it says how careful to be. The call itself never changes.</p>
      </div>
      {lead.length ? lead.map((f) => <Finding key={f.code} f={f} statement={st.get(f.code)} all={lens !== "me"} />)
        : <p className="cn-none">No finding was called likely by all who voted.</p>}
      <p className="cn-rest">
        They also agree that {s.agree_absent} other findings are unlikely. On {s.cant_tell.length} at least one of them can&rsquo;t tell, and {s.not_compared} are read by the model alone.
      </p>
      {lens === "clinician" && (
        <>
          <button type="button" className="pen-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Hide the votes" : `Every vote, ${rest.length} findings`}</button>
          {open && (
            <div ref={facts} data-stack className="tbl cn-table" tabIndex={0} role="region" aria-label="Every vote">
              <table style={{ minWidth: 760 }}>
                <thead><tr><th scope="col">Finding</th><th scope="col">Model</th><th scope="col">Second reader</th><th scope="col">Textbook</th><th scope="col">Together</th></tr></thead>
                <tbody>
                  {rest.map((f) => (
                    <tr key={f.code}>
                      <th scope="row">{f.name}<small className="n">{f.code}</small></th>
                      <td>{f.model.call ?? "–"}<small className="n">{f.model.probability != null && f.model.probability.toFixed(3)}</small></td>
                      <td>{f.classical.call ?? "–"}<small className="n">{f.classical.probability != null && f.classical.probability.toFixed(3)}</small></td>
                      <td>{f.rules.verdict === "met" ? "met" : f.rules.verdict === "not_met" ? "not met" : "–"}{f.rules.reason && <small>{f.rules.reason}</small>}</td>
                      <td>{f.agreement}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <details className="cn-more">
        <summary>The textbook on its own, and what agreement can&rsquo;t prove</summary>
        <p>The two models learned from the same labelled ECGs, so their agreement is not independent proof. “Normal ECGs here” is the middle 90% of normal ECGs in the training data, not a clinical range.</p>
        <TwoReaders criteria={criteria} statements={statements} />
      </details>
    </section>
  );
}
