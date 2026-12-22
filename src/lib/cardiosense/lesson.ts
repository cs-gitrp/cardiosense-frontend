/** "Read your own beat": a short lesson taught on the person's own typical beat, then three questions. Every number comes
 *  from the reading's measurements; a number the reading doubts (`measurements.check`) is never shown, and a refused
 *  reading gets no lesson. Nothing here judges the heart: the findings do that. */
import type { Analysis } from "./types";
import { measurementRows, type MeasurementRow } from "./reading";
import type { Part } from "./walk";

export interface LessonNumber { label: string; value: string; unit: string; usual: string; outside: boolean }
export interface LessonStep { key: string; shade: Part[]; title: string; text: string; number?: LessonNumber; missing?: string }
export interface Question { key: string; ask: string; options: string[]; answer: number; why: string; bands?: Part[] }
export interface Lesson { steps: LessonStep[]; questions: Question[] }

const usualOf = (r: MeasurementRow) => (r.range.kind === "under" ? `under ${r.range.n}` : r.range.kind === "between" ? r.range.text : "depends on rate");
const numberOf = (r: MeasurementRow | undefined, label: string): LessonNumber | undefined =>
  r && !r.doubt ? { label, value: r.value, unit: r.unit, usual: usualOf(r), outside: r.outside } : undefined;
const UNCLEAR = "Not clear enough on this recording to give a number.";

/** `hasP`: whether the typical beat has a measured P wave (see.timings.pOn). */
export function lessonOf(a: Pick<Analysis, "diagnosis" | "measurements" | "patient">, lead: string, hasP: boolean): Lesson | null {
  if (a.diagnosis.status === "refused" || !a.measurements?.ok) return null;
  const rows = measurementRows(a.measurements, a.patient?.sex);
  const row = (k: string) => rows.find((r) => r.key === k && !r.doubt);
  const beats = a.measurements.beats;
  const qt = row("qt");

  const steps: LessonStep[] = [
    {
      key: "beat", shade: [], title: "Your typical beat",
      text: `This is the average of ${beats ? `the ${beats} beats` : "the beats"} in your recording, drawn in lead ${lead}. Time runs left to right: each small square is 40 ms wide and 0.1 mV tall.`,
      number: numberOf(row("hr"), "Heart rate"),
    },
    hasP
      ? { key: "p", shade: ["p"], title: "The P wave", text: "The small bump before the spike: the upper chambers (atria) firing. It starts every normal beat." }
      : { key: "p", shade: [], title: "The P wave", text: "Usually a small bump before the spike: the upper chambers (atria) firing.", missing: "No clear P wave was measured on this recording, so there is nothing to shade. Some rhythms have none, and noise can hide one." },
    {
      key: "pr", shade: hasP ? ["pr"] : [], title: "The PR interval",
      text: "From the start of the P wave to the start of the spike: how long the signal takes to cross from the top of the heart to the bottom.",
      ...(row("pr") ? { number: numberOf(row("pr"), "PR interval") } : { missing: UNCLEAR }),
    },
    {
      key: "qrs", shade: ["qrs"], title: "The QRS",
      text: "The tall spike: the lower chambers (ventricles) switching on. Its width shows how quickly the signal spreads through them.",
      ...(row("qrs") ? { number: numberOf(row("qrs"), "QRS duration") } : { missing: UNCLEAR }),
    },
    {
      key: "stt", shade: ["st", "t"], title: "The ST segment and T wave",
      text: "After the spike, a flat stretch, then a wider, rounder hump: the lower chambers recovering, ready for the next beat. Readers check that the flat stretch sits level with the line before the beat.",
    },
    {
      key: "qt", shade: ["qt"], title: "The QT interval",
      text: `From the start of the spike to the end of the T wave: firing and recovering together.${qt ? ` Yours is ${qt.value} ms.` : ""} It shortens as the heart speeds up, so it is compared after correcting for heart rate (the QTc).`,
      ...(row("qtcf") ? { number: numberOf(row("qtcf"), "QTc") } : { missing: UNCLEAR }),
    },
  ];

  const questions: Question[] = [
    hasP
      ? { key: "find", bands: ["p", "qrs", "t"], ask: "On your beat, which shaded part is the lower chambers switching on?", options: ["1", "2", "3"], answer: 1,
          why: "Part 2, the tall spike: the QRS. Part 1 is the P wave (the upper chambers) and part 3 is the T wave (recovery)." }
      : { key: "find", bands: ["qrs", "st", "t"], ask: "On your beat, which shaded part is the lower chambers switching on?", options: ["1", "2", "3"], answer: 0,
          why: "Part 1, the tall spike: the QRS. Parts 2 and 3 are the ST segment and the T wave, the recovery." },
  ];
  const k = (["qrs", "pr", "hr"] as const).find((x) => row(x)), r = k && row(k);
  if (k && r) {
    const name = k === "hr" ? "heart rate" : k === "pr" ? "PR interval" : "QRS", u = usualOf(r);
    questions.push({
      key: "range", ask: `Your ${name} was ${r.value} ${r.unit}. Is that inside the usual range (${u} ${r.unit})?`,
      options: ["Inside", "Outside"], answer: r.outside ? 1 : 0,
      why: r.outside
        ? `Outside: ${r.value} is not ${u}. One number outside the range is a reason to look closer, not a diagnosis; the findings above say what the reading made of it.`
        : `Inside: ${r.value} is ${u.startsWith("under") ? u : `between ${u.replace("–", " and ")}`}. One number inside the range is a good sign, not the whole story.`,
    });
  }
  questions.push({
    key: "rate", ask: "When the heart beats faster, what happens to the QT interval?",
    options: ["It gets shorter", "It gets longer", "It stays the same"], answer: 0,
    why: "It gets shorter: each beat has less time to fire and recover. That is why the QT is corrected for heart rate (the QTc) before it is compared with the usual range.",
  });
  return { steps, questions };
}
