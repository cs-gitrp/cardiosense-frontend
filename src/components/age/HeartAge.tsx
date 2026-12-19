"use client";
/** Heart age: the ages whose ECGs usually look like this one, as a 90% range, never a single number on its own.
 * Off by default in the Me lens (one tap to see it). Renders nothing for a reading without it. The person's age, when
 * typed here, stays in this component: it is not stored or sent. Words are English only, kept here. */
import { int } from "@/lib/cardiosense/hood/format";
import Link from "next/link";
import { useId, useState } from "react";
import type { Analysis } from "@/lib/cardiosense/types";
import { useLens } from "@/lib/prefs/useLens";
import {
  MAX_AGE, MIN_AGE, bandOf, heartAgeData as D, heartAgeOf, inTen, pct, placeOf, usableAge, years,
  type HeartAgeReading,
} from "./age-data";

const SOURCES = {
  lima: { label: "Lima and others, Nature Communications, 2021", url: "https://pubmed.ncbi.nlm.nih.gov/34433816/" },
  attia: { label: "Attia and others, Circulation: Arrhythmia and Electrophysiology, 2019", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7661045/" },
};

export function HeartAge({ analysis }: { analysis: Analysis }) {
  const h = heartAgeOf(analysis);
  const lens = useLens();
  const id = useId();
  const [asked, setAsked] = useState(false);
  if (!h) return null;
  const open = lens !== "me" || asked;
  return (
    <section aria-labelledby={`${id}-h`} className="panel space-y-4 p-5" data-testid="heart-age">
      <div className="max-w-2xl space-y-1">
        <h2 id={`${id}-h`} className="font-display text-lg font-semibold text-ink">Heart age</h2>
        <p className="text-sm text-ink-2">
          The ages whose ECGs usually look like this one. It is a wide range, and it is not a test of your health.
        </p>
      </div>
      {lens === "me" && (
        <button type="button" className="btn-secondary" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setAsked(!asked)}>
          {open ? "Hide heart age" : "Show my heart age"}
        </button>
      )}
      <div id={`${id}-body`} hidden={!open}>{open && <Body h={h} fileAge={usableAge(analysis.patient?.age)} />}</div>
    </section>
  );
}

function Body({ h, fileAge }: { h: HeartAgeReading; fileAge: number | null }) {
  const lens = useLens();
  const id = useId();
  const [typed, setTyped] = useState("");
  const age = fileAge ?? usableAge(typed);
  const bad = fileAge === null && typed.trim() !== "" && age === null;
  const [lo, hi] = h.interval_90;
  return (
    <div className="space-y-5">
      <div aria-live="polite" className="space-y-1">
        <p className="font-display text-2xl font-semibold text-ink" data-testid="heart-age-range">
          This ECG looks typical for ages {lo} to {hi}
        </p>
        {lens !== "me" && (
          <p className="text-sm text-ink-2">
            Middle estimate {h.estimate_years}. In testing it was {years(D.test.overall.mae)} years off on average.
          </p>
        )}
      </div>
      <RangeBar range={h.interval_90} age={age} />
      {fileAge === null ? (
        <div className="space-y-1">
          <label htmlFor={`${id}-age`} className="block text-sm font-medium text-ink">Age when this was recorded (optional)</label>
          <input id={`${id}-age`} className="field w-28" inputMode="numeric" autoComplete="off" maxLength={3} value={typed}
            aria-invalid={bad} aria-describedby={`${id}-hint`} onChange={(e) => setTyped(e.target.value)} />
          <p id={`${id}-hint`} className="text-sm text-ink-3">
            {bad ? `Type an age from ${MIN_AGE} to ${MAX_AGE}. Heart age was never tested on anyone younger than ${MIN_AGE}.`
              : "To compare with the range. It isn't saved or sent."}
          </p>
        </div>
      ) : null}
      {age !== null && <Compare h={h} age={age} />}
      <Moves h={h} />
      {lens === "clinician" && <Numbers />}
      <p className="text-sm text-ink-2"><Link href="/evidence#heart-age" className="font-medium text-heart underline-offset-2 hover:underline">How well heart age was tested</Link></p>
    </div>
  );
}

/** The range on a line of ages, with the person's own age marked when known. The sentence above says the same. */
function RangeBar({ range: [lo, hi], age }: { range: [number, number]; age: number | null }) {
  const from = 16;
  const to = Math.max(100, hi, age ?? 0);
  const at = (v: number) => ((v - from) / (to - from)) * 100;
  return (
    <div aria-hidden className="max-w-2xl pt-5">
      <div className="relative h-3 rounded-full bg-surface-2">
        <div className="absolute inset-y-0 rounded-full bg-heart" style={{ left: `${at(lo)}%`, width: `${at(hi) - at(lo)}%` }} />
        {age !== null && (
          <div className="absolute -top-5 bottom-[-4px] w-0.5 bg-ink" style={{ left: `${at(age)}%` }}>
            <span className="absolute -top-0.5 left-1.5 whitespace-nowrap text-xs font-medium text-ink">{age}</span>
          </div>
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-xs text-ink-3">
        {[20, 40, 60, 80, 100].map((v) => (
          <span key={v} className="absolute -translate-x-1/2" style={{ left: `${at(v)}%` }}>{v}</span>
        ))}
      </div>
    </div>
  );
}

function Compare({ h, age }: { h: HeartAgeReading; age: number }) {
  const lens = useLens();
  const place = placeOf(h.interval_90, age);
  const { name, row } = bandOf(age);
  const gap = h.estimate_years - age;
  const lean = row.gap.median;
  const outsideTest = Math.round((1 - D.test.overall.coverage) * 100);
  const outsideElsewhere = h.coverage_external ? Math.round((1 - h.coverage_external[0]) * 100) : null;
  return (
    <div className="max-w-2xl space-y-2 text-sm text-ink-2" data-testid="heart-age-compare">
      <p className="font-medium text-ink">
        {place === "inside" ? `${age} is inside the range.`
          : place === "above" ? `The range starts above ${age}: this ECG looks like those of older people.`
          : `The range ends below ${age}: this ECG looks like those of younger people.`}
      </p>
      {place === "inside"
        ? <p>That is the usual result, so there is nothing to read into where in the range it falls.</p>
        : (
          <p>
            That happens without anything being wrong: about {outsideTest} in 100 people fell outside their range in testing
            {outsideElsewhere !== null && `, and up to ${outsideElsewhere} in 100 at other hospitals`}. It doesn&apos;t say
            what the reason is, and it is not a diagnosis. The reading itself is what matters; take any question about it to
            your doctor.
          </p>
        )}
      {Math.abs(lean) >= 2 && (
        <p>
          Heart age leans towards middle age. People aged {name.replace("-", " to ").replace("+", " and over")} usually read
          about {Math.round(Math.abs(lean))} years too {lean < 0 ? "young" : "old"}, so a gap like that is expected.
        </p>
      )}
      {lens !== "me" && (
        <p>
          Gap {gap > 0 ? "+" : ""}{gap} years. At this age the middle 90% of gaps ran from {years(row.gap.p5)} to
          +{years(row.gap.p95)} (median {years(lean)}, {int(row.n)} ECGs), and the range held for {pct(row.coverage)}.
        </p>
      )}
    </div>
  );
}

function Moves({ h }: { h: HeartAgeReading }) {
  const r = D.repeat;
  return (
    <div className="max-w-2xl space-y-2 text-sm text-ink-2">
      <h3 className="font-medium text-ink">What moves it</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Just recording again. The same person, twice within a week, read about {Math.round(r.median_change_years)} years
          apart ({r.people} hospital patients), and 1 in 10 moved by more than {Math.floor(r.p90_change_years)}. A small change between
          two ECGs means nothing.
        </li>
        <li>
          The hospital and its machine. The range held for {inTen(h.coverage_test)} people where the model learned (Brazil)
          {h.coverage_external && <>, and for {inTen(h.coverage_external[0])} at the hospital where it did worst</>}.
        </li>
        <li>
          Heart disease, in large groups. People whose heart age was far above their own had more heart conditions
          (<Source s={SOURCES.attia} />) and higher death rates (<Source s={SOURCES.lima} />). Those studies used other models,
          and they describe groups, not one person.
        </li>
      </ul>
      <h3 className="pt-1 font-medium text-ink">What it can&apos;t tell you</h3>
      <p>Whether your heart is healthy, how long you will live, or whether a habit is working. Don&apos;t use it to track progress.</p>
    </div>
  );
}

function Source({ s }: { s: { label: string; url: string } }) {
  return <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-heart underline-offset-2 hover:underline">{s.label}</a>;
}

const SITES: Record<string, string> = { ptbxl_fold10: "Germany (PTB-XL)", georgia: "USA (Georgia)", shaoxing: "China (Shaoxing)" };

/** Test and external results. Shown in the Clinician lens and on the evidence page. */
export function Numbers() {
  const note = useId();
  const rows = [
    { name: "Test, all (Brazil)", r: D.test.overall },
    { name: "Test, men", r: D.test.bySex.male },
    { name: "Test, women", r: D.test.bySex.female },
    ...Object.entries(D.test.byAge).map(([k, r]) => ({ name: `Test, ages ${k}`, r })),
    ...Object.entries(D.external).map(([k, v]) => ({ name: SITES[k] ?? k, r: v.overall })),
  ];
  return (
    <div className="space-y-2">
      <p id={note} className="max-w-3xl text-sm text-ink-2">
        How often the 90% range held, and how far off the middle estimate was. The target, set before training, was 88% to
        92% for the whole test, for men and for women.
      </p>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Heart age test results">
      <table className="w-full min-w-[520px] text-left text-sm" aria-describedby={note}>
        <thead>
          <tr className="border-b border-line text-ink-3">
            {["People", "ECGs", "Range held", "Average error", "Median gap"].map((c) => <th key={c} scope="col" className="py-2 pr-4 font-medium">{c}</th>)}
          </tr>
        </thead>
        <tbody className="tabular-nums text-ink-2">
          {rows.map(({ name, r }) => (
            <tr key={name} className="border-b border-line">
              <th scope="row" className="py-2 pr-4 font-medium text-ink">{name}</th>
              <td className="py-2 pr-4">{int(r.n)}</td>
              <td className="py-2 pr-4">{pct(r.coverage)}</td>
              <td className="py-2 pr-4">{years(r.mae)} years</td>
              <td className="py-2 pr-4">{r.gap.median > 0 ? "+" : ""}{years(r.gap.median)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
