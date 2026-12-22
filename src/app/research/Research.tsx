"use client";
import "@/components/hood/rooms.css";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/system/Markdown";
import { CARDS, COMMIT, ENTRIES, PROTOCOL, entryFor, type Card } from "@/lib/cardiosense/hood/research";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";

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

/** One experiment, read in the order it happened: the question, the rule fixed before any data, then what came out. */
function Experiment({ c }: { c: Card }) {
  const t = useT();
  const e = entryFor(c);
  return (
    <article className="rs-one" data-status={c.status} aria-labelledby={`card-${c.id}`}>
      <div className="rs-when"><span>{t("hood.research.ruleOn", { date: c.ruleDate })}</span></div>
      <div className="rs-ask">
        <h2 id={`card-${c.id}`} className="title-sub">{t(`hood.research.cards.${c.id}.title`)}</h2>
        <p>{t(`hood.research.cards.${c.id}.q`)}</p>
        <p className="rs-rule"><b>{t("hood.research.rule")}</b> {t(`hood.research.cards.${c.id}.rule`)}</p>
        {e && <details className="rs-more"><summary>{t("hood.research.readEntry")}</summary><div className="rs-md"><Markdown source={e.body} /></div></details>}
        {c.protocol && <details className="rs-more"><summary>{t("hood.research.protocol")}</summary><div className="rs-md"><Markdown source={PROTOCOL} /></div></details>}
      </div>
      <div className="rs-came">
        <p className="rs-verdict">{t(`hood.research.status.${c.status}`)}</p>
        <p>{t(`hood.research.cards.${c.id}.result`, c.slots)}</p>
      </div>
    </article>
  );
}

/** Before the notebook: be the researcher for one question. The rule is fixed; say what you expect; then the real result. */
function Guess() {
  const [said, setSaid] = useState<"yes" | "no" | null>(null);
  return (
    <section className="rs-guess" data-open={said ? "" : undefined} aria-labelledby="guess-h">
      <p className="kick">Try one yourself</p>
      <h2 id="guess-h" className="display-m">We trained a model on drifting recordings. Is it good enough to replace the old one?</h2>
      <p className="lede">The rule, written before any result: it may lose at most 0.002 on clean ECGs. What do you expect?</p>
      <div className="rs-say" role="group" aria-label="Your guess">
        <button type="button" className="btn-secondary" aria-pressed={said === "yes"} onClick={() => setSaid("yes")}>It passed</button>
        <button type="button" className="btn-secondary" aria-pressed={said === "no"} onClick={() => setSaid("no")}>It failed</button>
      </div>
      <div className="rs-scale" aria-hidden><i data-rule /><i data-got /><span data-rule>the rule: −0.002</span><span data-got>what it lost: −0.006</span></div>
      <p className="rs-told" aria-live="polite">{said && `${said === "no" ? "Right: it failed." : "It failed."} It handled drift far better, but lost 0.006 on clean ECGs, three times what the rule allowed. So it never replaced the old one: it only reads recordings that really drift.`}</p>
    </section>
  );
}

export default function Research() {
  const t = useT();
  const lens = useLens();
  const ref = useFocusableScrollers();
  return (
    <div ref={ref} className="hr">
      <header className="dm-open">
        <h1 className="display-l">The rule comes before the result</h1>
        <div><p className="lede">{t(`hood.research.lead.${lens}`, { commit: COMMIT })}</p><p className="hr-note">{t("hood.research.preprints")}</p></div>
      </header>
      <Guess />
      <section aria-label={t("hood.research.title")} className="rs-book">
        {CARDS.map((c) => <Experiment key={c.id} c={c} />)}
      </section>
      <section aria-labelledby="log-h">
        <div className="hr-two"><h2 id="log-h" className="display-m">{t("hood.research.allTitle")}</h2><p className="lede">{t("hood.research.allLead")}</p></div>
        <ul className="rs-log" data-testid="log">
          {ENTRIES.map((e) => (
            <li key={`${e.date}-${e.title}`}><details><summary><span>{e.date}</span><b>{e.title}</b></summary><div className="rs-md"><Markdown source={e.body} /></div></details></li>
          ))}
          <li><details><summary><span /><b>{t("hood.research.protocolTitle")}</b></summary><div className="rs-md"><Markdown source={PROTOCOL} /></div></details></li>
        </ul>
      </section>
    </div>
  );
}
