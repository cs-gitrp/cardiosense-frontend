"use client";
/** The question, asked as one sentence with its blanks to fill in. How many readings and how they are paired are settled
 *  here, before the first one, and what that can and can't find is said straight away, from the tries on real hearts. */
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { EmergencyHelp } from "@/components/keep/Symptoms";
import { Popover } from "@/components/ui/Popover";
import { Segmented } from "@/components/ui/Segmented";
import { EACH, MAX_SIDE, aboutMedicine, tidySide } from "@/lib/keep/experiment";
import check from "@/lib/keep/experiment-check.json";
import { redFlag } from "@/lib/keep/redflags";
import type { Experiment } from "@/lib/keep/types";
import { nameOf } from "./cards";

export type Asked = Pick<Experiment, "measure" | "sides" | "each" | "design">;
export const IDEAS: { name: string; sides: [string, string]; design: Experiment["design"] }[] = [
  { name: "Coffee", sides: ["after coffee", "before it"], design: "pairs" },
  { name: "A walk", sides: ["after a walk", "at rest"], design: "pairs" },
  { name: "A bad night", sides: ["after a bad night", "after a good one"], design: "groups" },
  { name: "Evenings", sides: ["in the evening", "in the morning"], design: "pairs" },
  { name: "Work days", sides: ["on a work day", "on a day off"], design: "groups" },
];

/** What a plan of this size found when it was tried on real hearts. */
export function findsWords(each: number, design: Experiment["design"]): string {
  const f = check.finds.find((x) => x.each === each)!.by, at = (bpm: number) => Math.round(f.find((x) => x.bpm === bpm)![design]);
  return `Tried on ${check.people} real hearts, ${each} each way ${design === "pairs" ? "on the same days" : "on different days"} found a true difference of 10 beats a minute ${at(10)} times in 100, and one of 20 beats ${at(20)} times in 100.`;
}

export function Ask({ whose, start, onStart }: {
  /** "my" or "Papa’s". */ whose: string; start?: Asked | null; onStart: (a: Asked) => Promise<unknown>;
}) {
  const [measure, setMeasure] = useState<Experiment["measure"]>(start?.measure ?? "hr");
  const [sides, setSides] = useState<[string, string]>(start?.sides ?? ["after coffee", "before it"]);
  const [each, setEach] = useState(start?.each ?? 5), [design, setDesign] = useState<Experiment["design"]>(start?.design ?? "pairs");
  const [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // "Run it again" lands on the question, filled in
  useEffect(() => { if (start) form.current?.scrollIntoView({ block: "center" }); }, [start]);
  const id = useId(), both = sides.join(" . "), alarm = redFlag(both), medicine = aboutMedicine(both);
  const a = tidySide(sides[0]), b = tidySide(sides[1]);
  const wrong = !a || !b ? "Fill in both sides, so there is something to compare." : a.toLowerCase() === b.toLowerCase() ? "Both sides say the same. Make them different, so there is something to compare." : null;
  const blank = (i: 0 | 1) => (
    // a text area, so a long name wraps on a phone instead of being cut; Enter still sends the form, as in any one-line box
    <textarea rows={1} className="xp-blank" value={sides[i]} maxLength={MAX_SIDE} autoComplete="off" spellCheck={false} aria-label={i ? "The other side, for example: before it" : "One side, for example: after coffee"}
      placeholder={i ? "before it" : "after coffee"} aria-invalid={(tried && !!wrong) || undefined} aria-describedby={`${id}-say`} style={{ width: `${Math.max(8, sides[i].length + 1)}ch` }}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); form.current?.requestSubmit(); } }}
      onChange={(e) => { const v = e.target.value.replace(/\s*\n\s*/g, " "); setSides(i ? [sides[0], v] : [v, sides[1]]); }} />
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true); setFailed(false);
    if (wrong || alarm || medicine || busy) return;
    setBusy(true);
    try { await onStart({ measure, sides: [a, b], each, design }); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <form ref={form} className="xp-ask" onSubmit={submit} noValidate aria-label="Ask a question">
      <div className="xp-sentence">
        Is {whose}{" "}
        <Popover label="What to measure" align="start" trigger={({ props }) => <button type="button" className="xp-pick" {...props}>{nameOf(measure)}<ChevronDown size={22} aria-hidden /></button>}>
          {(close) => <span className="xp-kinds">
            {([["hr", "Heart rate", "Beats a minute. Any watch strip or 12-lead ECG has it."], ["qtc", "QTc", "How long the heart takes to reset after a beat. Needs 12-lead ECGs; a watch strip can’t give it."]] as const).map(([k, n, d]) => (
              <button key={k} type="button" aria-pressed={measure === k} onClick={() => { setMeasure(k); close(); }}><b>{n}</b><small>{d}</small></button>
            ))}
          </span>}
        </Popover>{" "}
        different {blank(0)} than <span className="xp-last">{blank(1)}?</span>
      </div>
      {alarm && <EmergencyHelp className="xp-alarm" />}
      {medicine && !alarm && <p role="alert" className="cal xp-no">Not for medicines. Never start, stop, skip or change one to see what happens: ask the doctor or pharmacist who gave it to you.</p>}
      {tried && wrong && <p role="alert" className="cal xp-no">{wrong}</p>}
      <div className="xp-ideas" role="group" aria-label="Ideas">
        {IDEAS.map((x) => <button key={x.name} type="button" className="xp-idea" aria-pressed={x.sides[0] === sides[0] && x.sides[1] === sides[1]} onClick={() => { setSides(x.sides); setDesign(x.design); setTried(false); }}>{x.name}</button>)}
      </div>
      <div className="xp-plan">
        <div><p>Record them</p><Segmented label="How the readings are matched" value={design} onChange={setDesign} options={[{ value: "pairs", label: "both on the same day" }, { value: "groups", label: "on different days" }]} /></div>
        <div><p>{design === "pairs" ? "For how many days" : "How many each way"}</p><Segmented label="How many readings" value={String(each)} onChange={(v) => setEach(Number(v))} options={EACH.map((n) => ({ value: String(n), label: n, srLabel: `${n}` }))} /></div>
        <p id={`${id}-say`} className="xp-finds">{measure === "hr" ? findsWords(each, design) : "QTc comes from 12-lead ECGs, so this question needs those on both sides."}</p>
      </div>
      {failed && <p role="alert" className="cal xp-no">That could not be kept on this device. Try again.</p>}
      <button type="submit" className="btn-primary" disabled={busy || medicine || !!alarm}>Start this experiment <ArrowRight size={16} aria-hidden /></button>
    </form>
  );
}
