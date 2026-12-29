/** The seven numbers of the proof wall. Every figure in the words is worked out from the result files' own counts
 *  (hood/data/proof.json, written by scripts/make-hood-data.mjs --only proof); nothing here is typed in. */
import proof from "@/lib/cardiosense/hood/data/proof.json";
import { int, pc } from "@/lib/cardiosense/hood/format";
import type { Scene as Crowd } from "./crowd";

export interface Scene extends Crowd {
  /** what one dot is, one and many */ dot: [string, string];
  head: string; /** the same, where the crowd isn't there to see */ alone?: string; line: string; facts: [string, string][]; more: { href: string; text: string }; file: string;
}
type Proof = typeof proof;

const whole = (v: number) => String(Math.round(v * 100));
const range = ([a, b]: number[], digits = 1) => `${(a * 100).toFixed(digits)} to ${pc(b, digits)}`;
const SITE: Record<string, string> = { georgia_us: "Atlanta", cpsc2018_china: "China, 2018 challenge", chapman_shaoxing_china: "Shaoxing", ningbo_china: "Ningbo", sph_shandong_china: "Jinan" };

export function scenesFrom(p: Proof): Scene[] {
  const { unlikely: u, abroad: a, age: g, beats: b, likely: l, photos: f, red: r } = p;
  return [
    { id: "unlikely", numeral: pc(u.right / u.n), n: u.n, wrong: u.n - u.right, dot: ["call", "calls"], file: u.file,
      head: "When it says unlikely, it’s right.", line: `It called a finding unlikely ${int(u.n)} times. It was right ${int(u.right)} times.`,
      facts: [["Measured on", `${int(u.ecgs)} ECGs it never trained on, ${u.findings} findings each`], ["95% range", range(u.ci95)],
        ["To compare", `Most findings are rare, so answering no to everything would be right ${pc(u.always_no)} of the time.`],
        ["Remember", "No ECG rules a heart attack out. With chest pain, call 112."]],
      more: { href: "#findings", text: "See every finding, ranked" } },
    { id: "abroad", numeral: int(a.n), n: a.n, wrong: null, dot: ["ECG", "ECGs"], file: a.file,
      head: "Then we sent it abroad.", line: `${int(a.n)} ECGs from five collections in the United States and China. It trained on none of them, and still ranked the right ECG first ${whole(a.auc[0])} to ${whole(a.auc[1])} times in 100.`,
      facts: [...a.sites.map((s): [string, string] => [SITE[s.id] ?? s.id, `${int(s.n)} ECGs, ${whole(s.auc)} times in 100`]),
        ["At home, on the same findings", `${whole(a.home[0])} to ${whole(a.home[1])} times in 100`]],
      more: { href: "#hospitals", text: "See each hospital beside home" } },
    { id: "age", numeral: pc(g.right / g.n), n: g.n, wrong: g.n - g.right, dot: ["person", "people"], file: g.file,
      head: "It says 9 in 10.\nIt means 9 in 10.", line: `Heart age comes as a range built to hold the true age 9 times in 10. It held for ${int(g.right)} of ${int(g.n)} people.`,
      facts: [["Measured on", `${int(g.n)} people in Brazil it never trained on`], ["Typical miss", `${g.mae.toFixed(1)} years, on average`],
        ["In Germany, China and the US", `The same range held the true age ${whole(g.away.held[0])} to ${whole(g.away.held[1])} times in 100, for ${int(g.away.n)} more people.`]],
      more: { href: "#heart-age", text: "See heart age by sex and age" } },
    { id: "beats", numeral: pc(b.right / b.n), n: b.n, wrong: b.n - b.right, dot: ["heartbeat", "heartbeats"], file: b.file,
      head: "It hears the beat that doesn’t belong.", line: `${int(b.n)} extra beats from the lower chambers, marked by experts. It caught ${int(b.right)}.`,
      facts: [["Measured on", `${int(b.beats)} heartbeats in ${b.recordings} recordings it never trained on, one lead at a time`], ["95% range", range(b.ci95)],
        ["Ordinary beats", `${pc(b.ordinary)} called ordinary`], ["When it says “lower chamber”", `Right ${whole(b.precision)} times in 100`],
        ["Extra beats from the upper chambers", `The hard ones: ${whole(b.upper)} in 100 found`]],
      more: { href: "#extra-beats", text: "See every beat test" } },
    { id: "likely", numeral: pc(l.right / l.n, 0), n: l.n, wrong: l.n - l.right, dot: ["call", "calls"], file: l.file,
      head: "Likely is a word it has to earn.", line: `It said likely ${int(l.n)} times. It was right ${int(l.right)} times.`,
      facts: [["Measured on", `${int(l.ecgs)} ECGs it never trained on`], ["95% range", range(l.ci95)],
        ["Who may say it", `${l.words} of ${l.findings} findings. The rest say “possible”, because on earlier test ECGs they were right less than half the time or came up too rarely.`]],
      more: { href: "#findings", text: "See every finding, ranked" } },
    { id: "photos", numeral: int(f.n), n: f.n, wrong: f.n - f.right, dot: ["photo", "photos"], file: f.file,
      head: "Show it anything else.\nIt says no.", line: `${int(f.n)} everyday photos, ${int(f.right)} refusals. ${f.told_ecg ? `${int(f.told_ecg)} were told they hold an ECG.` : "It never saw an ECG that wasn’t there."}`,
      facts: [["Measured on", `${int(f.n)} photos of people, streets, food and animals, drawn at random from a public collection (COCO)`], ["Refused", `${int(f.right)} of ${int(f.n)}`],
        ["What it does read", "Photos and scans of a printed 12-lead ECG"]],
      more: { href: "#photos", text: "See how it reads real photos" } },
    { id: "red", numeral: int(r.n), n: r.n, wrong: r.n - r.right, dot: ["emergency", "emergencies"], file: r.file,
      head: "The smallest crowd here.\nThe one that matters most.", alone: r.right === r.n ? "Every emergency,\nsent to 112." : `${int(r.right)} of ${int(r.n)} emergencies,\nsent to 112.`, line: `${int(r.n)} messages describing an emergency, in English and Hinglish. ${int(r.right)} times, CardioBot said call 112.`,
      facts: [["Measured on", `${int(r.questions)} questions, with the real language models answering`], ["False alarms", r.false_alarms ? int(r.false_alarms) : "None"],
        ["Facts it made up", r.invented ? int(r.invented) : "None"], ["Who decides", "Fixed rules, before any language model is asked"]],
      more: { href: "#cardiobot", text: "See every kind of question" } },
  ];
}
export const SCENES = scenesFrom(proof);
