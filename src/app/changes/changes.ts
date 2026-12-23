/** What changed, newest first, in plain words: only what someone using the site would notice, with where to try it.
 *  Written by hand (commit messages are written for developers). Add to the top when something ships. */
export interface Change { title: string; what: string; href?: string; kind: "new" | "better" | "fixed" }
export interface Day { date: string; changes: Change[] }

export const CHANGES: Day[] = [
  { date: "2026-12-23", changes: [
    { kind: "new", title: "The atlas explains more", what: "The 25 findings written most often now say more about what they are, what usually happens next, and end with three questions to check yourself. A clinician has not read these yet; each page says so.", href: "/learn/afib" },
    { kind: "new", title: "Calipers that know our measurements", what: "Caliper ends snap to the wave edges we measured, a span is compared with our number, a QT gives a QTc by four formulas, and tapping a wave names it and gives its length.", href: "/read?demo=ptbxl00172_crbbb#trace" },
    { kind: "new", title: "More of the evidence", what: "How CardioBot did on its own question set, how well a photo of an ECG is turned back into a signal, and how the watch strips' beat classifier did, each with its uncertainty.", href: "/evidence#cardiobot" },
    { kind: "better", title: "The living heart shows more", what: "It now draws a blocked front or back branch of the left-side wiring, slow spread through the muscle, and complete heart block." },
    { kind: "new", title: "Was this clear?", what: "A one-tap answer at the end of each atlas page and the limits page. Only the answer is kept, as a count." },
    { kind: "fixed", title: "Calipers measured across beats", what: "A span from one beat's QRS to the next beat's T wave was called a QT. Intervals are now only named within one beat." },
  ] },
  { date: "2026-12-22", changes: [
    { kind: "new", title: "Next to a normal ECG", what: "Your typical beat beside another person's normal one at the same heart rate, plainly, with nothing marked; the evidence page says why.", href: "/read?demo=ptbxl00172_crbbb#beat" },
    { kind: "new", title: "Show me where", what: "A short walk through the beat behind a finding, one measured part at a time." },
    { kind: "new", title: "Tap a word to explain it", what: "Medical words in readings and the atlas open a plain explanation." },
    { kind: "new", title: "Read your own beat", what: "A two-minute lesson on your own typical beat, then three questions." },
    { kind: "new", title: "Beside yours", what: "Open a recording the model's map puts near yours as a real beat, with what its cardiologists wrote." },
    { kind: "new", title: "CardioBot speaks and listens", what: "Answers can be read aloud on your device. Speaking a question says first that your browser sends the sound to Google or Microsoft.", href: "/guide" },
    { kind: "new", title: "Works offline", what: "Pages you have visited open without a connection, and the site can be installed." },
    { kind: "fixed", title: "Lead buttons on the home page", what: "Some lead buttons ignored a click or lit every lead they passed; each now turns the heart to its own lead.", href: "/" },
  ] },
];
