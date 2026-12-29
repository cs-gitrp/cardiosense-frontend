"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { hrefOf, shortUnit, usePieces, whenOf } from "@/components/experiment/cards";
import { Deck } from "@/components/experiment/Deck";
import { Stage, type Flight } from "@/components/experiment/Stage";
import { questionOf, whoseOf } from "@/components/experiment/words";
import { answerOf, blocked, cardsFor, doubts, tableOf, type Answer, type Card, type Side } from "@/lib/keep/experiment";
import type { Experiment } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import "@/components/experiment/experiment.css";
import { facts } from "@/components/ui/facts";

/** Every number behind the picture, day by day where the days were matched. */
function Numbers({ e, a }: { e: Experiment; a: Answer }) {
  const u = shortUnit(e.measure);
  const link = (c: Card) => <Link href={hrefOf(c)!} className="pen-link">{whenOf(c)}</Link>;
  return (
    <details className="xp-how">
      <summary>Every reading in it</summary>
      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label="Every reading in this experiment">
        <table>
          <thead><tr>{e.design === "pairs" ? <><th scope="col">Day</th><th scope="col">{e.sides[0]}</th><th scope="col">{e.sides[1]}</th><th scope="col">Difference</th></> : <><th scope="col">Side</th><th scope="col">Recorded</th><th scope="col">Reading</th></>}</tr></thead>
          <tbody>
            {e.design === "pairs"
              ? a.cards[0].map((c, i) => {
                const d = a.cards[1][i], gap = c.value - d.value;
                return <tr key={c.ref}><th scope="row">{formatDay(c.day)}</th><td className="n"><Link href={hrefOf(c)!} className="pen-link">{c.value} {u}</Link></td><td className="n"><Link href={hrefOf(d)!} className="pen-link">{d.value} {u}</Link></td><td className="n">{gap > 0 ? "+" : gap < 0 ? "−" : ""}{Math.abs(gap)}</td></tr>;
              })
              : ([0, 1] as Side[]).flatMap((s) => a.cards[s].map((c) => <tr key={c.ref}><th scope="row">{e.sides[s]}</th><td>{link(c)}</td><td className="n">{c.value} {u}</td></tr>))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function Bench({ id }: { id: string }) {
  const t = useT(), name = useProfileName();
  const q = useKeepQuery(async (s) => {
    const e = (await s.experiments()).find((x) => x.id === id);
    if (!e) return null;
    const [profiles, readings, strips] = await Promise.all([s.profiles(), s.readings(e.profileId), s.strips(e.profileId)]);
    return { e, who: profiles.find((p) => p.id === e.profileId) ?? null, readings, strips };
  }, [id]);
  const d = q.state === "ready" ? q.data : null;
  const cards = useMemo(() => (d ? cardsFor(d.e, d.readings, d.strips) : []), [d]);
  const table = useMemo(() => (d ? tableOf(d.e, cards) : null), [d, cards]);
  const pieces = usePieces(table?.ready ? [...table.sides[0], ...table.sides[1]].map((c) => c.ref) : []);
  const flight = useRef<Flight | null>(null);
  const [over, setOver] = useState<Side | null>(null), [old, setOld] = useState(false), [asking, setAsking] = useState(false), [gone, setGone] = useState<Experiment | null>(null), [failed, setFailed] = useState(false), [turning, setTurning] = useState(false);
  const landed = useCallback(() => setTurning(false), []);
  const run = (fn: Parameters<typeof mutate>[0]) => mutate(fn).then(() => setFailed(false), () => setFailed(true));

  if (gone) return (
    <div className="xp xp-lost">
      <h1 className="display-l">Taken off the table.</h1>
      <p className="lede">Its readings are still in My heart, untouched.</p>
      <p className="xp-acts"><button type="button" className="btn-secondary" onClick={() => void run((s) => s.restoreExperiment(gone)).then(() => setGone(null))}>Put it back</button><Link href={`/my-heart/experiments?p=${encodeURIComponent(gone.profileId)}`} className="btn-ghost">All experiments</Link></p>
    </div>
  );
  if (q.state === "loading") return <Working page label="Laying out the cards" />;
  if (q.state === "error") return <p role="alert" className="kp-failed display-m">{t("keep.failed")}</p>;
  if (!d || !table) return (
    <div className="xp xp-lost">
      <h1 className="display-l">That experiment isn&rsquo;t on this device.</h1>
      <p className="lede">Experiments are kept in the browser they were made in, unless you keep your devices in sync.</p>
      <p className="xp-acts"><Link href="/my-heart/experiments" className="btn-primary">All experiments</Link></p>
    </div>
  );

  const { e } = d, whose = whoseOf(d.who, name(d.who)), p = encodeURIComponent(e.profileId);
  // nothing around the table gives the answer away while the cards are turning
  const opened = !!e.openedAt, a = opened && !turning ? answerOf(e, table) : null, notes = a ? doubts(e, a) : [];
  const deck = old ? [...table.older, ...table.fresh] : table.fresh;
  const lay = (c: Card, side: Side | null | undefined) => void run((s) => s.layCard(e.id, c.ref, side));
  const add = (
    <div className="xp-acts">
      {e.measure === "hr" && <Link href={`/my-heart/watch/import?p=${p}`} className="btn-secondary"><Plus size={15} aria-hidden /> Add watch strips</Link>}
      <Link href="/read" className={e.measure === "hr" ? "btn-ghost" : "btn-secondary"}>Read a 12-lead ECG</Link>
    </div>
  );
  const between = opened ? (
    <div className="xp-ready">
      <p>This answer needs {table.gone.length === 1 ? "a reading that is" : `${table.gone.length} readings that are`} no longer in My heart.</p>
      <button type="button" className="btn-secondary" onClick={() => void run((s) => s.reopenExperiment(e.id))}>Sort it again</button>
    </div>
  ) : deck.length ? (
    <Deck e={e} cards={deck} why={(c, side) => blocked(e, table, c, side)} onOver={setOver} onLeave={(c) => lay(c, null)}
      onPlace={(c, side, from) => { flight.current = { ref: c.ref, from }; lay(c, side); }} />
  ) : (
    <div className="xp-none">
      <span className="xp-slot" aria-hidden />
      <p><b>{table.have[0] + table.have[1] || table.sides[0].length || table.sides[1].length ? "Nothing left to sort." : "Nothing to sort yet."}</b> Record the next one, add it to My heart, and it will lie here face down.</p>
      {add}
      {table.older.length > 0 && !old && <button type="button" className="pen-link" onClick={() => setOld(true)}>Go through {table.older.length === 1 ? "1 older reading" : `${table.older.length} older readings`}</button>}
    </div>
  );
  return (
    <div className="xp xp-bench">
      <Link href={`/my-heart/experiments?p=${p}`} className="xp-backto">All experiments</Link>
      <header className="xp-ask-h">
        <h1 className={a ? "title-item" : "display-m"}>{questionOf(e, whose.your)}</h1>
        {!a && <p>{e.design === "pairs" ? `${table.have[0]} of ${e.each} days are complete.` : `${table.have[0]} of ${e.each}, and ${table.have[1]} of ${e.each}.`} The numbers stay covered until they are all in.</p>}
      </header>
      {failed && <p role="alert" className="cal xp-no">That change could not be kept on this device. Try again.</p>}
      <Stage e={e} t={table} opened={opened && table.ready} whose={whose.Your} pieces={pieces} story between={between} over={over} flight={flight}
        onOpen={() => { setTurning(true); void run((s) => s.openExperiment(e.id)); }} onLanded={landed} onPick={opened ? undefined : (c) => lay(c, undefined)} />

      {a ? (
        <div className="xp-after">
          <section className="xp-doubts" aria-labelledby="xp-doubts-h">
            <h2 id="xp-doubts-h" className="title-sub">{a.verdict ? "What else could have made it" : "What else was at work"}</h2>
            {notes.length > 0 ? (
              <ul>{notes.map((n) => (
                <li key={n.id} className="cal" data-look={n.id === "look" || undefined}>{n.text}
                  {n.cards && <span className="xp-open">{n.cards.map((c) => <Link key={c.ref} href={hrefOf(c)!} className="pen-link">Open {whenOf(c)}</Link>)}</span>}
                </li>
              ))}</ul>
            ) : <p>Nothing stands out in how these were recorded. Food, sleep, stress and anything else you didn&rsquo;t write down could still play a part.</p>}
          </section>
          <section className="xp-now" aria-labelledby="xp-now-h">
            <h2 id="xp-now-h" className="title-sub">How far to trust it</h2>
            <p>One experiment is a hint. The same answer twice, from new readings, is worth much more.</p>
            <p>It is about {whose.your} own readings, not about hearts in general, and it is not a diagnosis. A change that worries you is worth showing a doctor.</p>
            <div className="xp-acts">
              <Link href={`/my-heart/experiments?again=${encodeURIComponent(e.id)}`} className="btn-primary">Run it again</Link>
              <button type="button" className="btn-ghost" onClick={() => setAsking(true)}>Change the sorting</button>
              <button type="button" className="btn-ghost" onClick={() => void run(async (s) => setGone(await s.deleteExperiment(e.id)))}>Delete it</button>
            </div>
          </section>
          <Numbers e={e} a={a} />
        </div>
      ) : turning ? null : (
        <>
          <section className="xp-fair" aria-labelledby="xp-fair-h">
            <h2 id="xp-fair-h" className="title-sub">Make it a fair one</h2>
            <ul>
              <li><b>Keep the rest the same.</b> The same chair, the same time of day, five quiet minutes first.</li>
              <li>{e.design === "pairs" ? <><b>Two a day, both sides.</b> A day counts once it has one of each.</> : <><b>Mix the days.</b> If one side all comes first, anything else that changed since could be the reason.</>}</li>
              <li><b>Record by plan, not by feeling.</b> Readings made because something felt odd tell you about the odd moments.</li>
            </ul>
          </section>
          {table.out.length > 0 && (
            <details className="xp-how"><summary>Left out ({table.out.length})</summary>
              <ul className="xp-out">{table.out.map((c) => <li key={c.ref}>{whenOf(c)} <button type="button" className="pen-link" onClick={() => lay(c, undefined)} aria-label={`Bring back ${whenOf(c)}`}>Bring it back</button></li>)}</ul>
            </details>
          )}
          <div className="xp-acts"><button type="button" className="btn-ghost" onClick={() => void run(async (s) => setGone(await s.deleteExperiment(e.id)))}>Delete this experiment</button></div>
        </>
      )}
      <p className="xp-112">Feeling unwell is never part of an experiment. For chest pain, fainting or trouble breathing, stop and call <a href="tel:112">112</a>.</p>

      {asking && (
        <Dialog title="Change the sorting?" onClose={() => setAsking(false)}>
          <p>You have seen the numbers now, and they can steer the hand. If you move a card, the answer will say so from then on. Running it again with new readings is the fairer test.</p>
          <div className="kp-dialog-acts">
            <button type="button" className="btn-secondary" onClick={() => setAsking(false)}>Leave it</button>
            <button type="button" className="btn-primary" onClick={() => { setAsking(false); void run((s) => s.reopenExperiment(e.id)); }}>Turn them back and sort</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
