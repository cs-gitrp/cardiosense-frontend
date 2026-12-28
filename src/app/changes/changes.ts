/** What changed, newest first, in plain words: only what someone using the site would notice, with where to try it.
 *  Written by hand (commit messages are written for developers). Add to the top when something ships. */
export interface Change { title: string; what: string; href?: string; kind: "new" | "better" | "fixed" }
export interface Day { date: string; changes: Change[] }

export const CHANGES: Day[] = [
  { date: "2026-12-28", changes: [
    { kind: "new", title: "Four more experiments, two that miss their bar", what: "How often an ordinary photo is refused, how closely the overlay sits on your printed trace, and how well the printed words are read and sorted. What only partly worked now has its own button, instead of counting as worked.", href: "/research" },
  ] },
  { date: "2026-12-25", changes: [
    { kind: "fixed", title: "The drop at other hospitals was bigger than we showed", what: "Each outside hospital was set beside our average over all 71 findings, though it was scored on 6 to 17 of them. On the same findings the drop is larger at all five, and one hospital that looked better than home is not. Every average now carries its 95% range too.", href: "/evidence#hospitals" },
    { kind: "fixed", title: "The evidence and research pages stay up", what: "A new kind of result from the server could stop either page opening. Now a part that can't be drawn says so, and the rest stays." },
    { kind: "new", title: "Where your watch and CardioSense disagree", what: "The watch diary now puts the two answers on either side of the recording they are both about. Point at any mark on the charts to see that strip, and what the numbers can't say stays on the page with them.", href: "/my-heart/watch" },
    { kind: "new", title: "Photograph a printout", what: "On Read, the camera now guides you to a photo that can be read: it finds the page, says what to change, ticks off whole page, straight on, even light and sharp, and takes the picture by itself when all four hold. It is checked on your device; nothing is sent until you choose to use it.", href: "/read" },
    { kind: "better", title: "One cursor everywhere", what: "The pulse cursor from the home page now follows you through the whole site. Over text fields and real recordings it steps aside, so nothing is ever drawn on a measured trace." },
    { kind: "better", title: "Clearer words when a photo can't be read", what: "A picture with no lead labels on it is no longer told it holds an ECG, and a picture too small to read asks for the original photo." },
  ] },
  { date: "2026-12-24", changes: [
    { kind: "new", title: "The same heart on every device", what: "Sign in, keep a recovery key, and your readings and watch strips appear on your phone and laptop alike. Each one leaves your browser sealed with that key; our server cannot open it, and nothing else on the site needs an account.", href: "/my-heart/sync" },
    { kind: "new", title: "Your watch over the weeks", what: "Heart rate and extra beats from every watch strip, laid out over the weeks, with a table to read it as numbers.", href: "/my-heart/watch" },
    { kind: "new", title: "A page for your doctor", what: "Any watch strip printed on A4 at the paper speed and size doctors read, with its marks, your note and its limits.", href: "/my-heart/watch" },
    { kind: "better", title: "Pictures in your export, if you choose", what: "An export can now carry the pictures you kept of paper printouts. It is off unless you tick it, since a picture can show a name." },
    { kind: "better", title: "How well each file type is tested", what: "A reading from a file type we have not tried on public records now says so beside the recording." },
  ] },
  { date: "2026-12-23", changes: [
    { kind: "new", title: "Old printouts, many at once", what: "Choose photos or scans of paper ECGs from over the years; they are read one after another, each says how it went, and the ones you keep go on the timeline by the date printed on them.", href: "/my-heart/photos" },
    { kind: "fixed", title: "A reading page that would not open", what: "A reading whose second reader could not measure a value, such as a P wave in atrial fibrillation, stopped the whole page opening. It now says there was nothing to measure, which is itself evidence." },
    { kind: "new", title: "Two beats, one on top of the other", what: "Pick any beat of your recording and lay it over your typical beat, lined up on the main spike. An early or odd-shaped beat is shown first.", href: "/read?demo=ptbxl00452_pvc#beat" },
    { kind: "new", title: "Finding by finding, abroad", what: "How well each finding was read at five hospitals in other countries, each with its uncertainty, beside the same finding at home.", href: "/evidence#abroad" },
    { kind: "new", title: "The research desk, from the register", what: "Every experiment with its rule as written before the answer, whether it worked, whether it is in the product, and its figures read straight from the results. Five of ten did not work, and they are shown.", href: "/research" },
    { kind: "better", title: "Every source and its licence", what: "The data map lists each dataset and tool we use, its licence as the source states it, and what that licence asks of us.", href: "/data" },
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
