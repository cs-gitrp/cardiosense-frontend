"use client";
/** Why the cards stay face down: the same question asked a hundred times where nothing was different, both ways of looking. */
import check from "@/lib/keep/experiment-check.json";

const worst = check.falseCalls.find((f) => f.each === check.peeking.to)!.groups;
const WAYS = [
  { k: "wait", wrong: Math.round(worst), head: "All at once", say: `Cards down until ${check.peeking.to} are in on each side, then turned over together.` },
  { k: "peek", wrong: Math.round(check.peeking.falseCalls), head: "A look after every reading", say: `From the ${check.peeking.from === 3 ? "third" : `${check.peeking.from}th`} on, stopping at the first difference.` },
];

export function Checked() {
  return (
    <section className="xp-checked" aria-labelledby="xp-checked-h">
      <div>
        <h2 id="xp-checked-h" className="display-m">Why the cards stay face down.</h2>
        <p>Heart rates wander by themselves. Look after every reading, stop when the two sides seem to part, and you will find differences that were never there.</p>
        <p>We tried it on {check.hours} hours of real heartbeats from {check.people} people, sorting their half-minutes into two piles by the toss of a coin. Nothing separates two piles made like that, so every “difference” was a false one.</p>
      </div>
      <ul>
        {WAYS.map((w) => (
          <li key={w.k} data-way={w.k}>
            <p className="figure">{w.wrong} <small>in 100 wrong</small></p>
            <div className="xp-hundred" role="img" aria-label={`Of 100 experiments where nothing was different, ${w.wrong} claimed a difference`}>
              {Array.from({ length: 100 }, (_, i) => <i key={i} data-wrong={(i * 37 + 11) % 100 < w.wrong || undefined} />)}
            </div>
            <p><b>{w.head}.</b> {w.say}</p>
          </li>
        ))}
      </ul>
      <details className="xp-how">
        <summary>How the answer is worked out</summary>
        <div>
          <p>A difference is only called when its 95% interval leaves zero out. On different days the two sides are compared as two groups (Welch’s interval, which lets one side vary more than the other). On the same days, each day is its own comparison and the interval is Student’s, on the daily differences.</p>
          <p>Each figure on this page comes from {check.runs.toLocaleString("en-GB")} tries. Where nothing was different, the rule was wrong in {check.falseCalls.map((f) => `${f.groups}%`).join(", ")} of them with {check.falseCalls.map((f) => f.each).join(", ")} on each side, and in {check.falseCalls.map((f) => `${f.pairs}%`).join(", ")} with same-day pairs. For the pairs, an hour of the recording stood in for a day.</p>
          <p>Heartbeats: <a href={check.url} target="_blank" rel="noopener noreferrer" className="pen-link">MIT-BIH Normal Sinus Rhythm Database</a>, PhysioNet. The people in it had no significant rhythm problem, so a heart that has one may wander more than theirs.</p>
        </div>
      </details>
    </section>
  );
}
