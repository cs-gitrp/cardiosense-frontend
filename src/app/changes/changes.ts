/** What changed, newest first, in plain words: only what someone using the site would notice, with where to try it.
 *  Written by hand (commit messages are written for developers). Add to the top when something ships. */
export interface Change { title: string; what: string; href?: string; kind: "new" | "better" | "fixed" }
export interface Day { date: string; changes: Change[] }

/** What we are working on now: the only place on the site that talks about what isn't here yet. Three at most; take one out
 *  the day it ships and put it in the log below. */
export const NEXT: { title: string; what: string }[] = [
  { title: "Pocket ECG recorders", what: "Strips from a KardiaMobile, read straight from the PDF its app gives you." },
];

export const CHANGES: Day[] = [
  { date: "2026-12-29", changes: [
    { kind: "new", title: "The beat that goes missing", what: "Two real hearts where a signal sets out and no beat follows. Watch it take longer and longer to get through, then stop at the gate, with every crossing drawn under the trace and timed.", href: "/learn/2avb#missing" },
    { kind: "new", title: "Lost beats, found in your own ECG", what: "When the model calls second-degree block and your trace shows signals with no beat after them, the reading opens with that: how many, how long each one took, and a line for your doctor.", href: "/read" },
    { kind: "new", title: "It speaks up even when it can’t be sure", what: "269 test ECGs from hearts with a certain infarct, one small strip each. Turn \"I can’t settle this\" off and on, and watch 80 silent ones start to beat: 233 of 269 raised.", href: "/evidence#infarcts" },
    { kind: "better", title: "See what your photo missed", what: "When part of a photographed ECG gets lost, the page cuts out that piece of your own picture and shows how far the line could be followed. One tap opens the camera again, and it remembers whose heart it is.", href: "/read" },
    { kind: "better", title: "CardioBot puts safety first", what: "If a fixed safety rule finds something a doctor should see today, CardioBot says that before anything else, with the guideline it comes from. The questions for your doctor start there too.", href: "/guide" },
    { kind: "better", title: "Open the study behind the number", what: "When a printed line is one doctors often change, the page says how often, and one tap opens the study it was counted in. A watch’s \"Inconclusive\" now also says whether the reason we found is firm or only possible." },
    { kind: "fixed", title: "Hum and pacemaker spikes no longer count as beats", what: "Mains hum on a recording could be taken for extra heartbeats when we draw your heart. It is now measured and set aside first. On 475 ECGs marked by two cardiologists, 5,940 of 5,948 beats are found." },
    { kind: "new", title: "Ask your own heart", what: "Coffee or no coffee, a walk or a rest: record a few each way, sort them face down like cards, and turn them over together. You get the difference and how sure it is, by a rule we tried on 437 hours of real heartbeats.", href: "/my-heart/experiments" },
    { kind: "new", title: "We counted every answer", what: "Seven numbers, each drawn out of its own tests: one dot for every call, heartbeat or photo, and the wrong ones left in plain sight. Scroll, and the whole crowd runs through a heartbeat into the next number.", href: "/evidence" },
    { kind: "new", title: "What needs a doctor today comes first", what: "A few patterns on an ECG shouldn’t wait. When your recording shows one, that is the first thing on the page, with why and what to say. When two readers disagree about something serious, it says so instead of staying quiet.", href: "/read" },
    { kind: "new", title: "How you feel comes before any result", what: "Every reading now carries the signs that mean call 112, whatever the ECG shows, with the sources they come from." },
    { kind: "new", title: "Whose heart is it?", what: "Add an age and a sex and the reading uses the right limits for them. A child’s ECG is not read: CardioSense learned from adults, and says so.", href: "/read" },
    { kind: "better", title: "The Risk Lab asks first", what: "Its risk score was learned from people already sent for a heart scan. If that isn’t you, it tells you why the number wouldn’t fit, and gives none.", href: "/lab/clinical" },
    { kind: "better", title: "A research page of ideas that made it", what: "Which ideas are in CardioSense today, which we decided against, and the figures that settled each one.", href: "/research" },
  ] },
  { date: "2026-12-28", changes: [
    { kind: "new", title: "Four more ideas on the research desk", what: "How often an ordinary photo is refused, how closely the overlay sits on your printed trace, and how well the printed words are read and sorted, each figure beside the bar set for it.", href: "/research" },
  ] },
  { date: "2026-12-25", changes: [
    { kind: "fixed", title: "Hospitals compared like for like", what: "Each outside hospital is now set beside home on exactly the same findings, not on our average over all 71. The gap is larger that way at all five, 0.03 to 0.09, and every average carries its 95% range.", href: "/evidence#hospitals" },
    { kind: "fixed", title: "The evidence and research pages stay up", what: "A new kind of result from the server could stop either page opening. Now a part that can’t be drawn says so, and the rest stays." },
    { kind: "new", title: "Where your watch and CardioSense disagree", what: "The watch diary now puts the two answers on either side of the recording they are both about. Point at any mark on the charts to see that strip, and what the numbers can’t say stays on the page with them.", href: "/my-heart/watch" },
    { kind: "new", title: "Photograph a printout", what: "On Read, the camera now guides you to a photo that can be read: it finds the page, says what to change, ticks off whole page, straight on, even light and sharp, and takes the picture by itself when all four hold. It is checked on your device; nothing is sent until you choose to use it.", href: "/read" },
    { kind: "better", title: "One cursor everywhere", what: "The pulse cursor from the home page now follows you through the whole site. Over text fields and real recordings it steps aside, so nothing is ever drawn on a measured trace." },
    { kind: "better", title: "Clearer words when a photo can’t be read", what: "A picture with no lead labels on it is no longer told it holds an ECG, and a picture too small to read asks for the original photo." },
  ] },
  { date: "2026-12-24", changes: [
    { kind: "new", title: "The same heart on every device", what: "Sign in, keep a recovery key, and your readings and watch strips appear on your phone and laptop alike. Each one leaves your browser sealed with that key; our server cannot open it, and nothing else on the site needs an account.", href: "/my-heart/sync" },
    { kind: "new", title: "Your watch over the weeks", what: "Heart rate and extra beats from every watch strip, laid out over the weeks, with a table to read it as numbers.", href: "/my-heart/watch" },
    { kind: "new", title: "A page for your doctor", what: "Any watch strip printed on A4 at the paper speed and size doctors read, with its marks, your note and its limits.", href: "/my-heart/watch" },
    { kind: "better", title: "Pictures in your export, if you choose", what: "An export can now carry the pictures you kept of paper printouts. It is off unless you tick it, since a picture can show a name." },
    { kind: "better", title: "Check it opened right", what: "Readings from a watch or a hospital machine now remind you to compare the heart rate with the one the machine gave." },
  ] },
  { date: "2026-12-23", changes: [
    { kind: "new", title: "Old printouts, many at once", what: "Choose photos or scans of paper ECGs from over the years; they are read one after another, each says how it went, and the ones you keep go on the timeline by the date printed on them.", href: "/my-heart/photos" },
    { kind: "fixed", title: "A reading page that would not open", what: "A reading whose second reader could not measure a value, such as a P wave in atrial fibrillation, stopped the whole page opening. It now says there was nothing to measure, which is itself evidence." },
    { kind: "new", title: "Two beats, one on top of the other", what: "Pick any beat of your recording and lay it over your typical beat, lined up on the main spike. An early or odd-shaped beat is shown first.", href: "/read?demo=ptbxl00452_pvc#beat" },
    { kind: "new", title: "Finding by finding, abroad", what: "How well each finding was read at five hospitals in other countries, each with its uncertainty, beside the same finding at home.", href: "/evidence#abroad" },
    { kind: "new", title: "The research desk", what: "Every idea with the rule written before its answer, whether it made it into CardioSense, and its figures read straight from the results.", href: "/research" },
    { kind: "better", title: "Every source and its licence", what: "The data map lists each dataset and tool we use, its licence as the source states it, and what that licence asks of us.", href: "/data" },
    { kind: "new", title: "The atlas explains more", what: "The 25 findings written most often now say more about what they are, what usually happens next, and end with three questions to check yourself.", href: "/learn/afib" },
    { kind: "new", title: "Calipers that know our measurements", what: "Caliper ends snap to the wave edges we measured, a span is compared with our number, a QT gives a QTc by four formulas, and tapping a wave names it and gives its length.", href: "/read?demo=ptbxl00172_crbbb#trace" },
    { kind: "new", title: "More of the evidence", what: "How CardioBot did on its own question set, how well a photo of an ECG is turned back into a signal, and how the watch strips’ beat classifier did, each with its uncertainty.", href: "/evidence#cardiobot" },
    { kind: "better", title: "The living heart shows more", what: "It now draws a blocked front or back branch of the left-side wiring, slow spread through the muscle, and complete heart block." },
    { kind: "new", title: "Was this clear?", what: "A one-tap answer at the end of each atlas page and the limits page. Only the answer is kept, as a count." },
    { kind: "fixed", title: "Calipers measured across beats", what: "A span from one beat’s QRS to the next beat’s T wave was called a QT. Intervals are now only named within one beat." },
  ] },
  { date: "2026-12-22", changes: [
    { kind: "new", title: "Next to a normal ECG", what: "Your typical beat beside another person’s normal one at the same heart rate, plainly, with nothing marked; the evidence page says why.", href: "/read?demo=ptbxl00172_crbbb#beat" },
    { kind: "new", title: "Show me where", what: "A short walk through the beat behind a finding, one measured part at a time." },
    { kind: "new", title: "Tap a word to explain it", what: "Medical words in readings and the atlas open a plain explanation." },
    { kind: "new", title: "Read your own beat", what: "A two-minute lesson on your own typical beat, then three questions." },
    { kind: "new", title: "Beside yours", what: "Open a recording the model’s map puts near yours as a real beat, with what its cardiologists wrote." },
    { kind: "new", title: "CardioBot speaks and listens", what: "Answers can be read aloud on your device. Speaking a question says first that your browser sends the sound to Google or Microsoft.", href: "/guide" },
    { kind: "new", title: "Works offline", what: "Pages you have visited open without a connection, and the site can be installed." },
    { kind: "fixed", title: "Lead buttons on the home page", what: "Some lead buttons ignored a click or lit every lead they passed; each now turns the heart to its own lead.", href: "/" },
  ] },
];
