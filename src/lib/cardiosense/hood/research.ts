/**
 * The open research desk, from the snapshot of the backend's FINDINGS.md and the Paper 1 protocol
 * (data/research.json, scripts/make-hood-data.mjs). Each card's numbers are copied as written in its FINDINGS entry
 * (a test checks every one appears there), never computed or typed from memory.
 */
import research from "./data/research.json";

export interface Entry { title: string; date: string; body: string }

/** FINDINGS.md split at its "## <date>: <title>" headings, newest first as written. */
export function parseFindings(md: string): Entry[] {
  const out: Entry[] = [];
  const parts = md.replace(/\r\n/g, "\n").split(/\n(?=## )/);
  for (const p of parts) {
    const m = /^## (.+?)\n([\s\S]*)$/.exec(p.trim() + "\n");
    if (!m) continue;
    const [date, ...rest] = m[1].split(": ");
    out.push({ title: rest.length ? rest.join(": ") : m[1], date: rest.length ? date : "", body: m[2].trim() });
  }
  return out;
}

export const ENTRIES = parseFindings(research.findings);
export const PROTOCOL = research.protocol;
export const COMMIT = research.commit;

export type Status = "negative" | "notAdopted" | "done" | "partial" | "running";
export interface Card {
  id: "paper1" | "wander" | "wanderTraining" | "criteria" | "evidence" | "digitiser";
  status: Status;
  /** the date the rule was written, as the entry or protocol states it */
  ruleDate: string;
  /** start of the FINDINGS heading this card summarises */
  entry: string;
  /** numbers in the result, each exactly as written in that entry */
  slots: Record<string, string>;
  protocol?: boolean;
}

export const CARDS: Card[] = [
  { id: "paper1", status: "negative", ruleDate: "12 Dec 2026", entry: "Paper 1 pilot", protocol: true,
    slots: { a1: "0.0142", a4: "0.0671", a5: "0.0260" } },
  { id: "evidence", status: "partial", ruleDate: "17 Dec 2026", entry: "Evidence data",
    slots: { w: "0.938", m: "0.950", ext: "0.64", wander: "0.499" } },
  { id: "criteria", status: "done", ruleDate: "17 Dec 2026", entry: "Textbook criteria",
    slots: { rbbb: "0.70", lbbb: "0.80" } },
  { id: "wander", status: "done", ruleDate: "16 Dec 2026", entry: "Wander routing",
    slots: { routed: "0.935", served: "0.923" } },
  { id: "wanderTraining", status: "notAdopted", ruleDate: "15 Dec 2026", entry: "Training with wander",
    slots: { before: "0.158", after: "0.004", cost: "-0.006" } },
  { id: "digitiser", status: "running", ruleDate: "12 Dec 2026", entry: "digitiser benchmark harness",
    slots: { clean: "17.4", photo: "1.1" } },
];

export function entryFor(card: Card): Entry | undefined {
  return ENTRIES.find((e) => e.title.startsWith(card.entry));
}
