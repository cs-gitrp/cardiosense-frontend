import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CHANGES } from "@/app/changes/changes";
import { FULL } from "@/lib/cardiosense/findings/full";
import { en } from "./en";
import { hinglish } from "./hinglish";

/** What a visitor reads is about their heart, not about how far along the project is (Chandan, 29 Dec 2026); and no page
 *  may say a doctor reviewed something, because none has. Limits that change how to read a result stay: they say what
 *  the person should do. */
const STATUS = /not (yet )?(been )?(clinically )?(checked|reviewed|validated|tested|verified|built) (by|yet|on|against)|\bnot yet (fit|built|tested|checked|measured|available|supported)\b|\buntested\b|\bcoming soon\b|\bis planned\b|\bwork in progress\b|we are improving|(isn.t|not) set up|miss(es|ed)? (its|their|the) bar|did not work|didn.t work out|\bprototype\b|research demonstration/i;
const REVIEW = /(reviewed|approved|checked|verified|validated|endorsed) by (a |an |our )?(clinician|doctor|cardiologist|physician)|(clinician|doctor|cardiologist|physician)-(approved|reviewed|verified)|clinically (proven|validated)/i;

/** Asking people to have a reading checked is advice, not a claim that somebody did. */
const claims = (s: string) => s.replace(/(Have every reading|must be|should be) checked by a (doctor|clinician)/g, "");

const strings = (v: unknown, at = ""): [string, string][] =>
  typeof v === "string" ? [[at, v]] : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => strings(x, at ? `${at}.${k}` : k)) : [];

describe("wording a visitor sees", () => {
  it("the pattern catches the lines that were there", () => {
    for (const s of ["Not yet checked by a clinician.", "Indian ECGs are not yet tested.", "Signing in is planned.", "still poorly: we are improving them", "Sync isn’t set up on this server yet", "two that miss their bar"]) expect(s).toMatch(STATUS);
    for (const s of ["checked by a cardiologist", "Doctor-approved", "clinically proven"]) expect(s).toMatch(REVIEW);
  });
  it.each([["English", en], ["Hinglish", hinglish], ["the changes page", CHANGES], ["the atlas", FULL]] as [string, unknown][])("%s", (_, words) => {
    for (const [at, s] of strings(words)) {
      expect(s, at).not.toMatch(STATUS);
      expect(claims(s), at).not.toMatch(REVIEW);
    }
  });
  it("words written straight into the pages", () => {
    const SRC = resolve(__dirname, "../..");
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(d, f.name)) : /\.tsx$/.test(f.name) && !/\.test\./.test(f.name) ? [join(d, f.name)] : []));
    for (const f of [...walk(join(SRC, "app")), ...walk(join(SRC, "components"))]) {
      // comments are for developers
      const text = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "").replace(/&rsquo;|&apos;|\\u2019/g, "’");
      expect(STATUS.exec(text)?.[0], f).toBeUndefined();
      expect(REVIEW.exec(claims(text))?.[0], f).toBeUndefined();
    }
  });
});
