/**
 * The atlas in full: the 25 statements most often written on PTB-XL's recordings (atlas/prevalence.json ranks 1-25) and
 * second-degree block, which has a scene of its own, each with a longer explanation, what usually happens next, and three questions to check yourself.
 *
 * Written by CardioSense from the guideline documents each page lists (library.ts `sources`), in plain words. No
 * clinician has reviewed it, so no page may say or suggest that one has. It gives no advice on medicines or doses, and never says what a
 * particular person has: it describes what the pattern usually means and what doctors usually do next.
 */
export interface QuizItem { ask: string; options: string[]; answer: number; why: string }
export interface Full { about: string[]; next: string[]; quiz: QuizItem[] }

const CHEST = "Chest pain, pressure or tightness, breathlessness or fainting right now are an emergency whatever the ECG says: call 112.";

export const FULL: Record<string, Full> = {
  SR: {
    about: [
      "Every normal heartbeat starts in a small patch of tissue in the upper right chamber, the sinus node: the heart's own pacemaker. When each beat starts there, the ECG shows a small P wave before every main spike, pointing the same way each time, and the rhythm is called sinus rhythm.",
      "Sinus rhythm describes where the beat starts, not whether everything else is normal. A heart in sinus rhythm can still have other findings, which the rest of a reading lists separately.",
    ],
    next: ["Nothing, on its own. It is the rhythm a healthy heart is expected to have."],
    quiz: [
      { ask: "Where does a beat in sinus rhythm start?", options: ["In the sinus node, the heart's own pacemaker", "In the lower chambers", "Anywhere in the heart"], answer: 0, why: "The sinus node, in the upper right chamber, sets off every normal beat." },
      { ask: "What does the ECG show before every main spike in sinus rhythm?", options: ["Nothing", "A small P wave, the same each time", "A tall T wave"], answer: 1, why: "A P wave before each QRS, all alike, is the sign that each beat started in the sinus node." },
      { ask: "Does sinus rhythm mean the whole ECG is normal?", options: ["Yes", "No, it only says where the beat starts"], answer: 1, why: "Sinus rhythm is about the rhythm only; other findings are listed separately." },
    ],
  },
  NORM: {
    about: [
      "A normal ECG means the readers found nothing outside the usual ranges: the rhythm starts in the sinus node, the intervals are of normal length, the axis is normal, and the waves have their usual shapes.",
      "It is good news about this one recording, taken over about ten seconds at rest. It cannot rule out a rhythm problem that comes and goes, narrowed arteries that only show during exercise, or problems an ECG doesn't measure, such as most valve conditions.",
    ],
    next: [
      "Nothing because of the ECG itself.",
      "If you had symptoms that brought you here, such as palpitations or dizziness, a normal ECG between episodes doesn't explain them; tell your doctor, who may suggest a longer recording.",
      CHEST,
    ],
    quiz: [
      { ask: "How much of your heart's activity does one ordinary ECG record?", options: ["About ten seconds", "A whole day", "A week"], answer: 0, why: "A resting 12-lead ECG captures about ten seconds, which is why something that comes and goes can be missed." },
      { ask: "Can a normal ECG rule out every heart problem?", options: ["Yes", "No"], answer: 1, why: "It describes one short recording at rest; some problems only appear at other times or need other tests." },
      { ask: "You have chest pain now, but an ECG earlier was normal. What should you do?", options: ["Wait and see", "Call 112"], answer: 1, why: "Symptoms now are what matter: an earlier normal ECG says nothing about this moment." },
    ],
  },
  ABQRS: {
    about: [
      "The QRS is the main spike of each beat: the lower chambers being switched on. This statement says its shape is unusual, such as notched, slurred or split, without matching any more specific named pattern.",
      "On its own it doesn't point to a cause. It can come with old scarring, thickened muscle, a slower conduction path or simply the shape of a person's chest, and it often means little when everything else is normal.",
    ],
    next: [
      "Mention it to your doctor at your next visit. They will usually look at the whole ECG and, if they have one, compare it with an older ECG: a shape that has always been there matters less than a new one.",
      "Only if something else points the same way might they suggest an echocardiogram (an ultrasound of the heart).",
    ],
    quiz: [
      { ask: "What does the QRS show?", options: ["The upper chambers firing", "The lower chambers being switched on", "The heart resting"], answer: 1, why: "The QRS is the lower chambers (ventricles) switching on." },
      { ask: "Does an unusual QRS shape name a cause?", options: ["Yes", "No, on its own it doesn't"], answer: 1, why: "It describes a shape; the cause, if any, needs other findings or tests." },
      { ask: "What helps a doctor most in judging it?", options: ["An older ECG to compare with", "A blood pressure reading"], answer: 0, why: "A shape that has always been there usually matters less than one that is new." },
    ],
  },
  IMI: {
    about: [
      "This pattern, deep or wide Q waves in the leads that look at the bottom (inferior) wall of the heart, is what an old heart attack in that wall can leave behind: muscle that was starved of blood and replaced by scar no longer produces the usual signal.",
      "The ECG cannot tell when it happened, and the pattern is not always from a heart attack: lead placement, the position of the heart and some normal variants can produce similar Q waves. Many people with this pattern never knew they had an event.",
    ],
    next: [
      "See a doctor soon (it is not an emergency on its own). They usually compare it with any older ECG and ask about past symptoms.",
      "They may arrange an echocardiogram to see whether that wall moves normally, and check blood pressure, cholesterol, blood sugar and smoking, the things that protect the arteries.",
      CHEST,
    ],
    quiz: [
      { ask: "Which wall of the heart do the inferior leads (II, III, aVF) look at?", options: ["The bottom wall", "The front wall", "The back of the upper chambers"], answer: 0, why: "Leads II, III and aVF face the bottom (inferior) wall." },
      { ask: "Can the ECG tell when an old heart attack happened?", options: ["Yes, to the month", "No"], answer: 1, why: "Q waves can stay for years; their age can't be read from the ECG." },
      { ask: "Is this pattern always from a heart attack?", options: ["Yes", "No, other things can look similar"], answer: 1, why: "Lead placement, heart position and normal variants can make similar Q waves; doctors confirm with other tests." },
    ],
  },
  ASMI: {
    about: [
      "This pattern, Q waves or QS complexes in V1 to V3 or V4, is what an old heart attack in the front wall and the wall between the two lower chambers (the septum) can leave behind.",
      "Small or absent R waves in these leads also happen without any heart attack, from electrode placement too high on the chest, lung disease, a thickened left ventricle or a bundle branch block, so the pattern is a reason to look closer, not proof.",
    ],
    next: [
      "See a doctor soon (it is not an emergency on its own). Comparing with an older ECG, and sometimes repeating the ECG with carefully placed electrodes, settles many cases.",
      "An echocardiogram shows whether the front wall moves normally. The doctor will also look at blood pressure, cholesterol, blood sugar and smoking.",
      CHEST,
    ],
    quiz: [
      { ask: "Which leads look at the front wall and septum?", options: ["V1 to V4", "II, III and aVF", "I and aVL"], answer: 0, why: "The chest leads V1-V4 sit over the front of the heart and the septum." },
      { ask: "What can make this pattern appear without a heart attack?", options: ["Electrodes placed too high on the chest", "Drinking water"], answer: 0, why: "Misplaced chest electrodes are a well-known cause of a false pattern here." },
      { ask: "Which test shows whether the front wall moves normally?", options: ["An echocardiogram", "A urine test"], answer: 0, why: "An echo (ultrasound) watches the walls move." },
    ],
  },
  LVH: {
    about: [
      "The left ventricle is the main pumping chamber. When it has to work against high pressure for years, most often from high blood pressure and sometimes from a narrowed aortic valve, its wall thickens, and the ECG's waves grow taller.",
      "An ECG is a rough guide to wall thickness: it misses many thickened hearts and over-calls some thin ones, especially in young, slim or athletic people. An echocardiogram measures the wall directly.",
    ],
    next: [
      "Mention it to your doctor. They usually check your blood pressure, often more than once, and may arrange an echocardiogram to measure the wall.",
      "If the wall is thick, the usual aim is to find and treat the cause; that is a conversation for your doctor.",
    ],
    quiz: [
      { ask: "What is the most common cause of a thickened left ventricle?", options: ["Long-standing high blood pressure", "A cold", "Too much sleep"], answer: 0, why: "Working against high pressure for years is the most common cause." },
      { ask: "Which test measures the wall thickness directly?", options: ["An echocardiogram", "Another ECG"], answer: 0, why: "The ECG only suggests it; the echo measures it." },
      { ask: "Who can show tall waves without a thick wall?", options: ["Young, slim or athletic people", "Nobody"], answer: 0, why: "A thin chest wall and athletic hearts give tall voltages, so the voltage alone over-calls in them." },
    ],
  },
  NDT: {
    about: [
      "The T wave is the heart's recovery after each beat. This statement says the T waves look slightly unusual, flatter or a little different in shape, but not in a way that points to any particular cause.",
      "Such changes are common and come and go with posture, breathing, food, anxiety and many medicines. On their own they usually mean little.",
    ],
    next: ["Usually nothing. If an older ECG exists, a doctor may compare the two, and a change that is new matters more than one that has always been there."],
    quiz: [
      { ask: "What does the T wave show?", options: ["The lower chambers recovering", "The upper chambers firing"], answer: 0, why: "The T wave is the recovery (repolarisation) of the lower chambers." },
      { ask: "Can posture or a meal change the T wave a little?", options: ["Yes", "No"], answer: 0, why: "Small T-wave changes come and go with many everyday things." },
      { ask: "What usually happens after a non-diagnostic T change on its own?", options: ["Nothing, or a comparison with an older ECG", "An emergency operation"], answer: 0, why: "On its own it usually means little." },
    ],
  },
  LAFB: {
    about: [
      "The signal reaches the left ventricle through two main branches. In left anterior fascicular block, the front (anterior) branch conducts slowly, so the signal arrives by the other one and the heart's electrical direction, its axis, swings far to the left.",
      "It is common, especially with age, and on its own usually causes no symptoms and needs no treatment. Doctors note it because, together with other conduction delays, it can matter more.",
    ],
    next: ["Usually nothing on its own. A doctor may look at the rest of the ECG for other conduction delays, such as a right bundle branch block, and ask about dizziness or fainting."],
    quiz: [
      { ask: "Which way does the axis swing in left anterior fascicular block?", options: ["Far to the left", "Far to the right", "It doesn't change"], answer: 0, why: "With the front branch slow, the signal spreads from below and the axis turns leftward (about -45° or beyond)." },
      { ask: "Does it usually cause symptoms on its own?", options: ["Yes", "No"], answer: 1, why: "On its own it is usually silent and harmless." },
      { ask: "When does it matter more?", options: ["Together with other conduction delays", "After a large meal"], answer: 0, why: "Combined delays in the wiring are what doctors watch for." },
    ],
  },
  AFIB: {
    about: [
      "In atrial fibrillation the upper chambers quiver chaotically instead of contracting in order. The lower chambers get signals at random, so the pulse is irregular, often fast. On the ECG there are no clear P waves and the beats come at irregular intervals.",
      "It is the most common lasting rhythm problem, more so with age, high blood pressure and heart disease. It can cause palpitations, breathlessness or tiredness, or nothing at all. Its main danger is that blood can pool in the quivering chamber and form clots, which raises the risk of stroke; that risk can be lowered with treatment.",
    ],
    next: [
      "See a doctor soon. They usually confirm it on a 12-lead ECG, and if it comes and goes they may give you a monitor to wear for a day or more.",
      "They usually work out your stroke risk with a short score based on age, blood pressure, diabetes and other conditions, and decide with you whether a medicine to prevent clots is right. Blood tests (including the thyroid) and an echocardiogram are common.",
      "Treatment aims to control the heart rate or restore a regular rhythm; the choice is made with your doctor. " + CHEST,
    ],
    quiz: [
      { ask: "What is missing on the ECG in atrial fibrillation?", options: ["Clear P waves", "The QRS"], answer: 0, why: "The upper chambers quiver instead of firing together, so there are no distinct P waves." },
      { ask: "What is the main danger doctors try to prevent?", options: ["A stroke from a clot", "A broken rib"], answer: 0, why: "Blood can pool and clot in the quivering chamber; preventing stroke is the first concern." },
      { ask: "Can atrial fibrillation cause no symptoms at all?", options: ["Yes", "No"], answer: 0, why: "Many people feel nothing, which is why it is often found by chance." },
    ],
  },
  ISC_: {
    about: [
      "These are ST-segment and T-wave changes, the part of the beat when the lower chambers recover, of the kind seen when heart muscle gets too little blood. Here they are not confined to one area of the heart.",
      "Many other things cause the same changes: a thickened heart wall, some medicines, low potassium, fast heart rates, even breathing hard. So the pattern raises a question for a doctor rather than answering it.",
    ],
    next: [
      "See a doctor soon. They will ask whether you get chest pain or breathlessness with effort, compare with older ECGs, and may arrange blood tests, an exercise test or an imaging test of the blood supply.",
      CHEST,
    ],
    quiz: [
      { ask: "Which part of the beat changes here?", options: ["The ST segment and T wave", "The P wave"], answer: 0, why: "Reduced blood supply shows in the recovery part of the beat: ST and T." },
      { ask: "Can other things cause the same changes?", options: ["Yes, many", "No, only blocked arteries"], answer: 0, why: "Thick walls, medicines, low potassium and fast rates can all do it." },
      { ask: "You have chest pain right now. What do you do?", options: ["Call 112", "Book a visit next month"], answer: 0, why: "Chest pain now is an emergency whatever the ECG shows." },
    ],
  },
  PVC: {
    about: [
      "A premature ventricular contraction is an extra beat that starts early in the lower chambers instead of in the sinus node. On the ECG it is wide and oddly shaped, with no P wave before it, and is often followed by a short pause.",
      "Almost everyone has some, and occasional ones are usually harmless, though they can feel like a skipped or thumping beat. Caffeine, alcohol, poor sleep and stress can bring them on. They matter more when very frequent or when the heart has another problem.",
    ],
    next: [
      "Mention it to your doctor, especially if you feel them often. They may suggest a monitor worn for a day or more to count how many there are, blood tests such as potassium and thyroid, and sometimes an echocardiogram.",
      "Fainting, or extra beats with chest pain or breathlessness, needs a doctor straight away.",
    ],
    quiz: [
      { ask: "Where does a PVC start?", options: ["In the lower chambers", "In the sinus node"], answer: 0, why: "It starts early in a ventricle, not in the heart's normal pacemaker." },
      { ask: "How does it usually look on the ECG?", options: ["Wide and oddly shaped, with no P wave before it", "Exactly like the other beats"], answer: 0, why: "Starting in the ventricle, it spreads slowly and looks wide." },
      { ask: "Which test counts how many extra beats you have in a day?", options: ["A monitor worn for 24 hours or more", "A single 10-second ECG"], answer: 0, why: "A longer recording gives the number (the burden), which is what decides whether they matter." },
    ],
  },
  IRBBB: {
    about: [
      "The signal reaches the right ventricle a little late, giving a small extra bump (an rSR' shape) in V1, while the main spike stays almost normal in width (110 to 119 ms in adults).",
      "It is common in healthy people, especially the young and athletic, and on its own is usually harmless. Rarely it comes with a hole between the upper chambers or extra strain on the right side, which a doctor would look for only if something else suggests it.",
    ],
    next: ["Usually nothing. A doctor might arrange an echocardiogram only if there are other clues, such as a heart murmur or breathlessness."],
    quiz: [
      { ask: "What makes it 'incomplete'?", options: ["The QRS is only slightly wide, under 120 ms", "It only happens at night"], answer: 0, why: "The pattern is there but the QRS stays under 120 ms." },
      { ask: "Is it common in healthy young people?", options: ["Yes", "No"], answer: 0, why: "It is a frequent normal variant." },
      { ask: "Which side of the heart does the signal reach late?", options: ["The right", "The left"], answer: 0, why: "The right bundle branch is the one delayed." },
    ],
  },
  STD_: {
    about: [
      "The ST segment is the short flat stretch right after the main spike. Here it sits a little lower than the baseline in some leads, without the pattern of any one area of the heart.",
      "ST depression can come from reduced blood supply, but also from a thickened wall, some heart medicines, low potassium, a fast rate or a slightly misplaced baseline. Small amounts are common.",
    ],
    next: [
      "Mention it to your doctor. They will ask about symptoms with effort and may compare with older ECGs or suggest an exercise test.",
      CHEST,
    ],
    quiz: [
      { ask: "Where is the ST segment?", options: ["Right after the main spike", "Before the P wave"], answer: 0, why: "It runs from the end of the QRS to the start of the T wave." },
      { ask: "Is ST depression always from blocked arteries?", options: ["No", "Yes"], answer: 0, why: "Thick walls, medicines, low potassium and fast rates can also cause it." },
      { ask: "What should you do if it comes with chest pain right now?", options: ["Call 112", "Ignore it"], answer: 0, why: "Chest pain now is an emergency." },
    ],
  },
  VCLVH: {
    about: [
      "The waves are taller than the usual limits, which is one of the signs of a thickened left ventricle, but nothing else on the ECG supports it.",
      "Tall voltages on their own are very common in young, slim and athletic people, whose hearts sit close to the chest wall. Without other signs they usually mean little.",
    ],
    next: ["Usually nothing on its own. If your blood pressure is high or a doctor hears a murmur, they may arrange an echocardiogram to measure the wall."],
    quiz: [
      { ask: "What has been found?", options: ["Tall waves only", "A thick wall measured by ultrasound"], answer: 0, why: "Only the voltage limit is met; nothing has been measured directly." },
      { ask: "Who commonly has tall waves without a thick wall?", options: ["Young, slim or athletic people", "Only older people"], answer: 0, why: "A thin chest wall brings the heart close to the electrodes." },
      { ask: "Which test would measure the wall if needed?", options: ["An echocardiogram", "A chest X-ray"], answer: 0, why: "The echo measures wall thickness directly." },
    ],
  },
  STACH: {
    about: [
      "Sinus tachycardia is a normal rhythm, starting in the sinus node, that is faster than 100 beats a minute. It is the heart's ordinary response to exercise, fever, pain, anxiety, caffeine, dehydration or blood loss.",
      "It is usually a sign of something else going on rather than a heart problem in itself. A fast rate at rest that doesn't settle can point to an overactive thyroid, anaemia or other conditions.",
    ],
    next: [
      "Often nothing: repeat the ECG after resting quietly. If it stays fast at rest, a doctor may look for a cause with blood tests such as a blood count and thyroid test.",
    ],
    quiz: [
      { ask: "Where does each beat start in sinus tachycardia?", options: ["In the sinus node, as normal", "In the lower chambers"], answer: 0, why: "The rhythm is normal; only the rate is fast." },
      { ask: "Above what rate is it called tachycardia?", options: ["100 beats a minute", "60 beats a minute"], answer: 0, why: "A sinus rate above 100 bpm." },
      { ask: "What is a common, harmless cause?", options: ["Exercise or coffee", "Sleeping"], answer: 0, why: "The heart speeds up for many everyday reasons." },
    ],
  },
  "1AVB": {
    about: [
      "In first-degree AV block every signal from the upper chambers does reach the lower chambers, just a little late: the PR interval is longer than 200 ms. Nothing is actually blocked, despite the name.",
      "It is common, especially in older people and fit athletes, and on its own usually causes no symptoms. Some medicines that slow the heart can lengthen the PR interval.",
    ],
    next: ["Usually nothing on its own; mention it at your next check-up. A doctor may review whether any of your medicines slow conduction, and ask about dizziness or fainting."],
    quiz: [
      { ask: "What is longer than usual?", options: ["The PR interval", "The QRS"], answer: 0, why: "The PR interval is over 200 ms." },
      { ask: "Does every signal still get through?", options: ["Yes, just late", "No, some are blocked"], answer: 0, why: "In first-degree block every P wave is followed by a QRS." },
      { ask: "Is it usually serious on its own?", options: ["No", "Yes"], answer: 0, why: "On its own it is usually harmless." },
    ],
  },
  "2AVB": {
    about: [
      "Each beat starts as a signal in the upper chambers and has to pass one gate, the AV node, to reach the lower ones. In second-degree AV block some signals get through and some don't, so now and then a P wave stands alone with no beat after it.",
      "Doctors look at how it fails. If the PR interval changes around the lost beat, usually longer each time and then short again, it is Mobitz type I, also called Wenckebach. If the PR stays the same and a beat drops without warning, it is Mobitz type II. When two or more signals in a row are lost, it is called advanced or high-grade block.",
      "The difference matters because it hints at where the gate is failing. Type I is usually in the AV node itself, and can come from a strong calming nerve signal, as in sleep or in highly trained athletes. Type II and high-grade block more often mean trouble lower down, in the wiring of the lower chambers.",
    ],
    next: [
      "See a doctor soon. They will look for a cause that can be put right, such as a medicine, a thyroid problem or sleep apnoea, and often ask for an echocardiogram and a recording over a day or longer.",
      "For type I without symptoms, doctors usually watch rather than treat. For type II and high-grade block with no cause that can be put right, the guideline recommends a pacemaker, with or without symptoms.",
      `Fainting, nearly fainting or a very slow pulse with this finding is an emergency. ${CHEST}`,
    ],
    quiz: [
      { ask: "What does a lone P wave mean here?", options: ["A signal set out and no beat followed", "The heart beat twice", "The lead fell off"], answer: 0, why: "The upper chambers fired, but the signal stopped at the gate." },
      { ask: "The PR grows longer, longer, then a beat is lost. Which type is it?", options: ["Mobitz type II", "Mobitz type I (Wenckebach)"], answer: 1, why: "A PR that changes around the lost beat is type I; in type II it stays the same." },
      { ask: "Two signals in a row are lost. What is it called?", options: ["First-degree block", "Advanced or high-grade block"], answer: 1, why: "Two or more lost in a row, with some still getting through, is advanced (high-grade) block." },
    ],
  },
  IVCD: {
    about: [
      "The signal spreads through the lower chambers more slowly than usual, making the QRS wider than 110 ms, but without the typical pattern of a right or left bundle branch block.",
      "It can be seen with a thickened or enlarged heart, old scarring, some medicines and high potassium, and sometimes in people with no heart disease.",
    ],
    next: ["Mention it to your doctor. They may compare with older ECGs and, if there are other clues, arrange an echocardiogram."],
    quiz: [
      { ask: "What is wider than usual?", options: ["The QRS", "The P wave"], answer: 0, why: "Slow spread through the ventricles widens the QRS." },
      { ask: "Does it have a bundle branch block's pattern?", options: ["No", "Yes"], answer: 0, why: "That is what makes it 'non-specific'." },
      { ask: "Which test looks at the heart's size and pumping?", options: ["An echocardiogram", "A hearing test"], answer: 0, why: "An echo shows the chambers and their movement." },
    ],
  },
  SARRH: {
    about: [
      "In sinus arrhythmia the rhythm starts normally in the sinus node, but the rate rises a little as you breathe in and falls as you breathe out.",
      "It is a sign of a healthy, responsive nervous system, most obvious in children, young adults and fit people, and becomes less marked with age.",
    ],
    next: ["Nothing. It is normal."],
    quiz: [
      { ask: "What makes the rate change in sinus arrhythmia?", options: ["Breathing", "Eating"], answer: 0, why: "The rate rises on breathing in and falls on breathing out." },
      { ask: "Is it normal?", options: ["Yes", "No"], answer: 0, why: "It is normal, especially in the young." },
      { ask: "Where does each beat start?", options: ["In the sinus node", "In the lower chambers"], answer: 0, why: "The rhythm is sinus; only the spacing varies." },
    ],
  },
  NST_: {
    about: [
      "The ST segment, the flat stretch after the main spike, shows small changes that don't meet the criteria for any particular cause.",
      "Such changes are common and can come from posture, breathing, medicines, body salts or the heart's shape. On their own they usually mean little.",
    ],
    next: ["Mention it to your doctor. They may compare with an older ECG; a new change matters more than an old one. " + CHEST],
    quiz: [
      { ask: "What does 'non-specific' mean here?", options: ["It doesn't point to one cause", "It is very serious"], answer: 0, why: "The change doesn't match any particular pattern." },
      { ask: "What helps a doctor judge it?", options: ["Comparing with an older ECG", "Your shoe size"], answer: 0, why: "Old versus new is the key question." },
      { ask: "Are small ST changes common?", options: ["Yes", "No"], answer: 0, why: "They come and go with many everyday things." },
    ],
  },
  ISCAL: {
    about: [
      "These ST and T-wave changes sit in the leads facing the front and side of the left ventricle (V3 to V6, I and aVL), in a pattern seen with reduced blood supply to that area.",
      "They are not specific: a thickened wall ('strain'), some medicines and body-salt changes can look the same. So they raise a question for a doctor rather than answering it.",
    ],
    next: [
      "See a doctor soon. They will ask about chest pain or breathlessness with effort, compare with older ECGs, and may arrange blood tests, an exercise test or imaging of the blood supply.",
      CHEST,
    ],
    quiz: [
      { ask: "Which area do these leads look at?", options: ["The front and side of the left ventricle", "The upper chambers"], answer: 0, why: "V3-V6, I and aVL face the anterolateral wall." },
      { ask: "What else can look the same?", options: ["A thickened heart wall", "Nothing"], answer: 0, why: "LVH 'strain' is a common look-alike." },
      { ask: "Chest pain right now: what do you do?", options: ["Call 112", "Wait for your next check-up"], answer: 0, why: "Symptoms now are an emergency." },
    ],
  },
  SBRAD: {
    about: [
      "Sinus bradycardia is a normal rhythm, starting in the sinus node, that is slower than 50 beats a minute (older texts use 60).",
      "It is common and healthy in fit people and during sleep. It matters when it causes symptoms such as dizziness, fainting or unusual tiredness, or when it comes from medicines or an underactive thyroid.",
    ],
    next: [
      "Usually nothing, if you feel well. If you get dizzy, faint or tire easily, see a doctor: they may review medicines, check the thyroid and suggest a longer recording.",
    ],
    quiz: [
      { ask: "Below what rate is it called bradycardia in the 2018 guideline?", options: ["50 beats a minute", "80 beats a minute"], answer: 0, why: "The 2018 guideline uses 50 bpm; older texts used 60." },
      { ask: "Who commonly has a slow resting rate?", options: ["Fit, athletic people", "Nobody healthy"], answer: 0, why: "A trained heart pumps more per beat and needs fewer beats." },
      { ask: "When does it need a doctor?", options: ["When it causes dizziness or fainting", "Never"], answer: 0, why: "Symptoms are what make a slow rate matter." },
    ],
  },
  QWAVE: {
    about: [
      "A Q wave is the small first dip of the main spike. Here some related leads show Q waves that are wider or deeper than usual.",
      "Such Q waves can be left by an old heart attack, but they also occur in normal hearts (in leads III and aVR particularly), with a thickened wall, or from electrode placement. On their own they are a reason to look closer.",
    ],
    next: ["Mention it to your doctor. Comparing with an older ECG helps most; if there's doubt, an echocardiogram shows whether the walls move normally."],
    quiz: [
      { ask: "What is a Q wave?", options: ["The first dip of the main spike", "The last wave of the beat"], answer: 0, why: "It is the first downward part of the QRS." },
      { ask: "Can Q waves be normal?", options: ["Yes, in some leads", "Never"], answer: 0, why: "Small Q waves are normal in several leads, and larger ones can be normal in III and aVR." },
      { ask: "What could an old heart attack leave behind?", options: ["Wide, deep Q waves", "A faster heart rate"], answer: 0, why: "Scarred muscle gives wide, deep Q waves in the leads facing it." },
    ],
  },
  CRBBB: {
    about: [
      "In complete right bundle branch block the right branch of the heart's wiring doesn't conduct, so the right ventricle is switched on late, by the signal spreading slowly across from the left. The QRS is 120 ms or wider, with an M-shaped rSR' in V1.",
      "It is common, more so with age, and on its own is often harmless. It can also come with lung conditions, strain on the right side of the heart, or other heart disease, and a new one in someone with symptoms is looked at more closely.",
    ],
    next: ["Mention it to your doctor. They may compare with older ECGs and, if there are other clues such as breathlessness, arrange an echocardiogram."],
    quiz: [
      { ask: "Which side of the heart is switched on late?", options: ["The right", "The left"], answer: 0, why: "The right bundle branch isn't conducting." },
      { ask: "How wide is the QRS in a complete block?", options: ["120 ms or more", "Under 100 ms"], answer: 0, why: "Complete block widens the QRS to 120 ms or more." },
      { ask: "Is it often harmless on its own?", options: ["Yes", "No"], answer: 0, why: "Many people have it without heart disease." },
    ],
  },
  CLBBB: {
    about: [
      "In complete left bundle branch block the left branch of the wiring doesn't conduct, so the main pumping chamber is switched on late and slowly. The QRS is 120 ms or wider, with broad, notched R waves in the leads on the left side.",
      "Unlike a right bundle branch block, it more often comes with an underlying heart condition, such as high blood pressure, narrowed arteries or a weakened heart muscle. It also hides other ECG signs, which makes the ECG harder to read.",
    ],
    next: [
      "Discuss it with your doctor. An echocardiogram is usually arranged to check how well the heart pumps; other tests depend on what that shows.",
      "A new left bundle branch block together with chest pain is treated as an emergency: call 112.",
    ],
    quiz: [
      { ask: "Which chamber is switched on late?", options: ["The left ventricle, the main pump", "The right atrium"], answer: 0, why: "The left bundle branch isn't conducting." },
      { ask: "Which test is usually arranged?", options: ["An echocardiogram", "None"], answer: 0, why: "An echo checks how well the heart pumps." },
      { ask: "What makes it urgent?", options: ["Being new together with chest pain", "Being found at a routine check"], answer: 0, why: "Chest pain is an emergency on its own, and a left bundle branch block can hide the usual signs of a heart attack, so doctors act quickly." },
    ],
  },
  ILMI: {
    about: [
      "This pattern, Q waves in the leads facing the bottom wall (II, III, aVF) and the side wall (V5, V6), is what an old heart attack involving both areas can leave behind.",
      "As with other old heart attack patterns, the ECG can't tell when it happened, and similar Q waves can come from other causes. It is a reason for a doctor to look closer.",
    ],
    next: [
      "See a doctor soon (it is not an emergency on its own). They usually compare with older ECGs and may arrange an echocardiogram, and look at blood pressure, cholesterol, blood sugar and smoking.",
      CHEST,
    ],
    quiz: [
      { ask: "Which walls are involved?", options: ["The bottom and side walls", "Only the front wall"], answer: 0, why: "II, III, aVF face the bottom wall; V5, V6 the side." },
      { ask: "Can the ECG date the event?", options: ["No", "Yes"], answer: 0, why: "Old Q waves can't be dated from the ECG." },
      { ask: "Which test checks whether those walls move normally?", options: ["An echocardiogram", "A blood count"], answer: 0, why: "An echo watches the walls move." },
    ],
  },
};

export const fullFor = (code: string): Full | undefined => FULL[code];
