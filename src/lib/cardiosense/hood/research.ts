/**
 * The open research desk, from the snapshot of the backend's FINDINGS.md and the Paper 1 protocol
 * (data/research.json, scripts/make-hood-data.mjs). The cards themselves come from the backend's register: see desk.ts.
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
