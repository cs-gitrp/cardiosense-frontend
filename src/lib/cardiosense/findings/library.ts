/**
 * The findings library: what each of the 71 PTB-XL statements means, told three ways.
 *   me:       one or two plain sentences (English and Hinglish). Never a diagnosis; calm; says what to do only through `care`.
 *   spot:     for the Learner lens: how to see it on an ECG (textbook criteria, AHA/ACCF/HRS wording where it exists).
 *   care:     how a reading should talk about it if it is LIKELY:
 *             "calm"    common or usually harmless on its own
 *             "mention" worth mentioning to your doctor at your next visit
 *             "soon"    worth seeing a doctor about soon
 *             "urgent"  if you have symptoms now (chest pain, fainting, breathlessness), seek emergency help (112)
 *   group:    the atlas section.
 *   sources:  the published sources the wording rests on (sources.ts).
 * Checked by tests: every served statement has an entry, Hinglish keeps every number, nothing names a medicine or a dose.
 */
import type { SourceId } from "./sources";

export type Care = "calm" | "mention" | "soon" | "urgent";
export type Group = "normal" | "rhythm" | "conduction" | "muscle" | "blood-supply" | "waves";

export interface Finding {
  code: string;
  group: Group;
  care: Care;
  me: { en: string; hinglish: string };
  spot: string;
  sources: SourceId[];
}

export const GROUPS: Record<Group, { en: string; hinglish: string; blurb: string }> = {
  normal: { en: "Overall", hinglish: "Overall", blurb: "Statements about the ECG as a whole." },
  rhythm: { en: "Rhythm", hinglish: "Rhythm (dhadkan ki chaal)", blurb: "Where each beat starts and how regularly the beats come." },
  conduction: { en: "Conduction", hinglish: "Conduction (signal ka raasta)", blurb: "How the electrical signal travels through the heart." },
  muscle: { en: "Heart muscle and chambers", hinglish: "Dil ki muscle aur chambers", blurb: "Thickened walls and enlarged chambers." },
  "blood-supply": { en: "Blood supply", hinglish: "Khoon ki supply", blurb: "Signs of reduced blood flow to the heart muscle, now or in the past." },
  waves: { en: "Wave shapes", hinglish: "Waves ki shape", blurb: "Descriptions of a wave’s size or shape, without naming a cause." },
};

export const FINDINGS: Finding[] = [
  // ---------------------------------------------------------------- overall
  {
    code: "NORM", group: "normal", care: "calm",
    me: {
      en: "No abnormality was seen in this recording. It describes this one ECG; it can’t rule out every heart problem.",
      hinglish: "Is recording mein koi abnormality nahi dikhi. Yeh sirf is ECG ki baat hai; isse har dil ki problem rule out nahi hoti.",
    },
    spot: "Sinus rhythm 50-100 bpm, PR 120-200 ms, QRS under 120 ms, QTc within limits, normal axis, and no Q waves, ST or T changes beyond normal variants.",
    sources: ["ptbxl", "aha-2007-ii"],
  },

  // ---------------------------------------------------------------- rhythm
  {
    code: "SR", group: "rhythm", care: "calm",
    me: {
      en: "Each beat starts in the heart’s natural pacemaker, the way it should.",
      hinglish: "Har dhadkan dil ke natural pacemaker se shuru ho rahi hai, jaisa hona chahiye.",
    },
    spot: "A P wave before every QRS, upright in leads I and II, at 50-100 bpm.",
    sources: ["aha-2007-ii"],
  },
  {
    code: "SBRAD", group: "rhythm", care: "calm",
    me: {
      en: "A normal rhythm, but slower than 50 beats a minute. Common in fit people and during sleep.",
      hinglish: "Rhythm normal hai, par 50 beats per minute se dheemi. Fit logon mein aur neend mein yeh aam hai.",
    },
    spot: "Sinus P waves with a rate below 50 bpm (the 2018 guideline’s threshold; older texts use 60).",
    sources: ["brady-2018"],
  },
  {
    code: "STACH", group: "rhythm", care: "calm",
    me: {
      en: "A normal rhythm, but faster than 100 beats a minute. Often from exercise, stress, fever or caffeine.",
      hinglish: "Rhythm normal hai, par 100 beats per minute se tez. Aksar exercise, stress, bukhaar ya chai-coffee se hota hai.",
    },
    spot: "Sinus P waves with a rate above 100 bpm.",
    sources: ["svt-2015"],
  },
  {
    code: "SARRH", group: "rhythm", care: "calm",
    me: {
      en: "The beat speeds up a little as you breathe in and slows as you breathe out. Normal, especially in young people.",
      hinglish: "Saans andar lene par dhadkan thodi tez aur chhodne par thodi dheemi hoti hai. Yeh normal hai, khaaskar young logon mein.",
    },
    spot: "Sinus P waves with beat-to-beat (RR) variation of more than about 120-160 ms, usually following breathing.",
    sources: ["aha-2007-ii"],
  },
  {
    code: "AFIB", group: "rhythm", care: "soon",
    me: {
      en: "The upper chambers seem to be quivering instead of beating in order, so the beats come irregularly. Worth seeing a doctor about soon: it is common and treatable.",
      hinglish: "Upar ke chambers order mein dhadakne ki jagah kaanp rahe lagte hain, isliye dhadkan be-tarteeb aati hai. Jaldi doctor ko dikhayein: yeh aam hai aur iska ilaaj hota hai.",
    },
    spot: "No distinct P waves (fibrillatory baseline) and irregularly irregular RR intervals.",
    sources: ["af-2023"],
  },
  {
    code: "AFLT", group: "rhythm", care: "soon",
    me: {
      en: "The upper chambers seem to be circling a fast electrical loop. Worth seeing a doctor about soon.",
      hinglish: "Upar ke chambers mein ek tez electrical loop chal raha lagta hai. Jaldi doctor ko dikhayein.",
    },
    spot: "Regular sawtooth flutter waves, often near 300 per minute, best seen in II, III, aVF and V1; ventricular rate often 150 with 2:1 conduction.",
    sources: ["svt-2015"],
  },
  {
    code: "PSVT", group: "rhythm", care: "soon",
    me: {
      en: "Episodes of a fast, regular rhythm that start above the lower chambers and stop on their own. Worth seeing a doctor about soon.",
      hinglish: "Tez aur regular dhadkan ke daure jo neeche ke chambers se upar shuru hote hain aur apne aap ruk jaate hain. Jaldi doctor ko dikhayein.",
    },
    spot: "A narrow-QRS tachycardia (usually 150-250 bpm) with abrupt onset and offset; P waves hidden or just after the QRS.",
    sources: ["svt-2015"],
  },
  {
    code: "SVTAC", group: "rhythm", care: "soon",
    me: {
      en: "A fast rhythm that starts above the lower chambers, but not from the normal pacemaker. Worth seeing a doctor about soon.",
      hinglish: "Ek tez rhythm jo neeche ke chambers se upar shuru hoti hai, par normal pacemaker se nahi. Jaldi doctor ko dikhayein.",
    },
    spot: "Rate above 100 bpm with narrow QRS complexes and P waves that are absent, abnormal in shape or not sinus in origin.",
    sources: ["svt-2015"],
  },
  {
    code: "SVARR", group: "rhythm", care: "mention",
    me: {
      en: "Some beats start above the lower chambers but outside the normal pacemaker. Often harmless; worth mentioning to your doctor.",
      hinglish: "Kuch dhadkanein neeche ke chambers se upar, par normal pacemaker ke bahar shuru ho rahi hain. Aksar nuksaan-deh nahi; doctor ko zaroor batayein.",
    },
    spot: "An irregular rhythm of supraventricular origin (narrow QRS) that does not meet the criteria for a named rhythm such as atrial fibrillation or flutter.",
    sources: ["aha-2007-ii", "ptbxl"],
  },
  {
    code: "PAC", group: "rhythm", care: "calm",
    me: {
      en: "An extra beat that starts early in the upper chambers. Very common and usually harmless.",
      hinglish: "Upar ke chambers se ek extra beat jo time se pehle aati hai. Bahut aam hai aur aksar nuksaan-deh nahi.",
    },
    spot: "An early, narrow QRS preceded by a P wave of different shape from the sinus P waves, usually followed by a short pause.",
    sources: ["aha-2007-ii"],
  },
  {
    code: "PVC", group: "rhythm", care: "mention",
    me: {
      en: "An extra beat that starts early in the lower chambers. Common; occasional ones are usually harmless. Worth mentioning if you feel them often.",
      hinglish: "Neeche ke chambers se ek extra beat jo time se pehle aati hai. Aam hai; kabhi-kabhaar ho to aksar nuksaan-deh nahi. Baar-baar mehsoos ho to doctor ko batayein.",
    },
    spot: "An early, wide (120 ms or more) QRS without a preceding P wave, with the T wave pointing opposite to the QRS, usually followed by a full compensatory pause.",
    sources: ["va-2017"],
  },
  {
    code: "PRC(S)", group: "rhythm", care: "calm",
    me: {
      en: "One or more extra beats that come early. Common and usually harmless.",
      hinglish: "Ek ya zyada extra beats jo time se pehle aati hain. Aam hai aur aksar nuksaan-deh nahi.",
    },
    spot: "Premature complexes whose origin (atrial or ventricular) is not specified.",
    sources: ["ptbxl"],
  },
  {
    code: "BIGU", group: "rhythm", care: "mention",
    me: {
      en: "Every second beat is an early extra beat. Worth mentioning to your doctor.",
      hinglish: "Har doosri beat ek extra early beat hai. Doctor ko zaroor batayein.",
    },
    spot: "A normal beat and a premature beat alternating (1:1), origin not specified.",
    sources: ["ptbxl"],
  },
  {
    code: "TRIGU", group: "rhythm", care: "mention",
    me: {
      en: "Every third beat is an early extra beat. Worth mentioning to your doctor.",
      hinglish: "Har teesri beat ek extra early beat hai. Doctor ko zaroor batayein.",
    },
    spot: "Two normal beats followed by one premature beat, repeating; origin not specified.",
    sources: ["ptbxl"],
  },
  {
    code: "PACE", group: "rhythm", care: "calm",
    me: {
      en: "The heart is being helped by an artificial pacemaker that seems to be working normally. Pacing changes the shape of the whole trace, so read the rest with care.",
      hinglish: "Dil ko ek artificial pacemaker madad kar raha hai jo theek kaam karta lag raha hai. Pacing poore trace ka shape badal deti hai, isliye baaki reading dhyaan se padhein.",
    },
    spot: "Sharp pacing spikes followed by captured P waves or (usually wide) QRS complexes.",
    sources: ["brady-2018"],
  },

  // ---------------------------------------------------------------- conduction
  {
    code: "1AVB", group: "conduction", care: "calm",
    me: {
      en: "The signal takes a little longer than usual to pass from the upper to the lower chambers. Often harmless on its own; worth mentioning at your next check-up.",
      hinglish: "Signal ko upar se neeche ke chambers tak pahunchne mein thoda zyada time lag raha hai. Akele mein aksar nuksaan-deh nahi; agle check-up mein zaroor batayein.",
    },
    spot: "PR interval longer than 200 ms, with every P wave followed by a QRS.",
    sources: ["brady-2018"],
  },
  {
    code: "LPR", group: "conduction", care: "calm",
    me: {
      en: "The gap between the upper and lower chambers’ signals is longer than usual. Often harmless on its own.",
      hinglish: "Upar aur neeche ke chambers ke signal ke beech ka gap normal se lamba hai. Akele mein aksar nuksaan-deh nahi.",
    },
    spot: "PR interval above 200 ms (a measurement statement; compare first-degree AV block).",
    sources: ["brady-2018", "ptbxl"],
  },
  {
    code: "2AVB", group: "conduction", care: "soon",
    me: {
      en: "Some signals from the upper chambers don’t reach the lower chambers, so beats are skipped. Worth seeing a doctor about soon.",
      hinglish: "Upar ke chambers ke kuch signal neeche tak nahi pahunch rahe, isliye kuch beats chhoot jaati hain. Jaldi doctor ko dikhayein.",
    },
    spot: "Some P waves are not followed by a QRS: with gradual PR lengthening before the dropped beat (Mobitz I) or without it (Mobitz II).",
    sources: ["brady-2018"],
  },
  {
    code: "3AVB", group: "conduction", care: "urgent",
    me: {
      en: "The signals from the upper chambers seem not to reach the lower chambers at all. This needs a doctor’s attention promptly; if you feel faint or breathless, seek emergency help.",
      hinglish: "Upar ke chambers ke signal neeche tak bilkul nahi pahunch rahe lagte. Ise jaldi doctor ko dikhana zaroori hai; chakkar ya saans phoolne par emergency help lein.",
    },
    spot: "P waves and QRS complexes march independently (AV dissociation), with more P waves than QRS complexes and a slow escape rhythm.",
    sources: ["brady-2018"],
  },
  {
    code: "CRBBB", group: "conduction", care: "calm",
    me: {
      en: "The signal reaches the right side of your heart a little late. Common and often harmless on its own; worth mentioning to your doctor.",
      hinglish: "Signal dil ke right side tak thoda der se pahunch raha hai. Aam hai aur akele mein aksar nuksaan-deh nahi; doctor ko zaroor batayein.",
    },
    spot: "QRS 120 ms or wider; rsr', rsR' or rSR' in V1 or V2; a wide S wave in I and V6 (longer than the R wave or over 40 ms).",
    sources: ["aha-2009-iii"],
  },
  {
    code: "IRBBB", group: "conduction", care: "calm",
    me: {
      en: "A small delay in the signal reaching the right side of your heart. Common and usually harmless.",
      hinglish: "Signal ko dil ke right side tak pahunchne mein thodi si der. Aam hai aur aksar nuksaan-deh nahi.",
    },
    spot: "The right bundle branch block pattern (rSR' in V1-V2) with QRS 110-119 ms in adults.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "CLBBB", group: "conduction", care: "mention",
    me: {
      en: "The signal reaches the left side of your heart late. It can come with other heart conditions, so it’s worth discussing with your doctor.",
      hinglish: "Signal dil ke left side tak der se pahunch raha hai. Yeh doosri dil ki conditions ke saath ho sakta hai, isliye doctor se zaroor baat karein.",
    },
    spot: "QRS 120 ms or wider; broad notched or slurred R in I, aVL, V5 and V6; absent q waves in I, V5 and V6; ST and T opposite to the QRS.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "ILBBB", group: "conduction", care: "mention",
    me: {
      en: "A small delay in the signal reaching the left side of your heart. Worth mentioning to your doctor.",
      hinglish: "Signal ko dil ke left side tak pahunchne mein thodi si der. Doctor ko zaroor batayein.",
    },
    spot: "QRS 110-119 ms with left ventricular hypertrophy-like pattern, R peak time over 60 ms in V4-V6 and absent q waves in I, V5 and V6.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "LAFB", group: "conduction", care: "calm",
    me: {
      en: "One branch of the left-side wiring conducts more slowly, shifting the heart’s electrical direction to the left. Often harmless on its own.",
      hinglish: "Left side ki wiring ki ek branch dheere signal le ja rahi hai, jisse dil ki electrical direction left ki taraf ho jaati hai. Akele mein aksar nuksaan-deh nahi.",
    },
    spot: "Frontal axis -45 to -90 degrees; qR in aVL; rS in II, III and aVF; QRS under 120 ms.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "LPFB", group: "conduction", care: "mention",
    me: {
      en: "One branch of the left-side wiring conducts more slowly, shifting the heart’s electrical direction to the right. Worth mentioning to your doctor.",
      hinglish: "Left side ki wiring ki ek branch dheere signal le ja rahi hai, jisse dil ki electrical direction right ki taraf ho jaati hai. Doctor ko zaroor batayein.",
    },
    spot: "Frontal axis +90 to +180 degrees; rS in I and aVL; qR in III and aVF; QRS under 120 ms; other causes of right axis excluded.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "IVCD", group: "conduction", care: "mention",
    me: {
      en: "The signal spreads through the lower chambers more slowly than usual, without the pattern of a specific bundle branch block. Worth mentioning to your doctor.",
      hinglish: "Signal neeche ke chambers mein normal se dheere phail raha hai, par kisi khaas bundle branch block jaisa pattern nahi. Doctor ko zaroor batayein.",
    },
    spot: "QRS over 110 ms in adults without the criteria of right or left bundle branch block.",
    sources: ["aha-2009-iii"],
  },
  {
    code: "WPW", group: "conduction", care: "soon",
    me: {
      en: "There seems to be an extra electrical path between the upper and lower chambers. Worth seeing a doctor about soon, especially if you get spells of a racing heart.",
      hinglish: "Upar aur neeche ke chambers ke beech ek extra electrical raasta lagta hai. Jaldi doctor ko dikhayein, khaaskar agar kabhi dhadkan achaanak bahut tez ho jaati ho.",
    },
    spot: "Short PR (under 120 ms), a slurred upstroke of the QRS (delta wave) and a widened QRS.",
    sources: ["svt-2015"],
  },

  // ---------------------------------------------------------------- muscle and chambers
  {
    code: "LVH", group: "muscle", care: "mention",
    me: {
      en: "The wall of the main pumping chamber may be thicker than usual, often from long-standing high blood pressure. An ECG can only suggest this; an echo scan can check it. Worth mentioning to your doctor.",
      hinglish: "Dil ke main pumping chamber ki deewar normal se moti ho sakti hai, aksar lambe samay ke high BP se. ECG sirf ishaara deta hai; echo test se check hota hai. Doctor ko zaroor batayein.",
    },
    spot: "Increased QRS voltage (e.g. Sokolow-Lyon SV1 + RV5/V6 over 35 mm, or Cornell RaVL + SV3 over 28 mm in men, 20 mm in women), often with ST-T strain changes and left atrial abnormality.",
    sources: ["aha-2009-v"],
  },
  {
    code: "VCLVH", group: "muscle", care: "calm",
    me: {
      en: "The waves are taller than usual, which can come with a thicker heart wall, but is also common in young, slim or athletic people. On its own it means little; an echo scan can check.",
      hinglish: "Waves normal se oonchi hain, jo moti dil ki deewar ke saath ho sakti hain, par young, patle ya athletic logon mein bhi aam hai. Akele mein iska zyada matlab nahi; echo test se check ho sakta hai.",
    },
    spot: "QRS voltage criteria for LVH met without the other supporting features (ST-T strain, left atrial abnormality, axis change).",
    sources: ["aha-2009-v"],
  },
  {
    code: "RVH", group: "muscle", care: "mention",
    me: {
      en: "The wall of the right pumping chamber may be thicker than usual, which can come with lung or heart-valve conditions. Worth discussing with your doctor; an echo scan can check.",
      hinglish: "Dil ke right pumping chamber ki deewar normal se moti ho sakti hai, jo phephdon ya valve ki conditions ke saath ho sakta hai. Doctor se baat karein; echo test se check ho sakta hai.",
    },
    spot: "Right axis deviation, a dominant R wave in V1 (R/S over 1), deep S waves in V5-V6, often with right atrial abnormality and right-sided ST-T changes.",
    sources: ["aha-2009-v"],
  },
  {
    code: "SEHYP", group: "muscle", care: "mention",
    me: {
      en: "The wall between the two lower chambers may be thicker than usual. An ECG can only hint at this; an echo scan can check. Worth mentioning to your doctor.",
      hinglish: "Neeche ke dono chambers ke beech ki deewar normal se moti ho sakti hai. ECG sirf ishaara deta hai; echo test se check hota hai. Doctor ko zaroor batayein.",
    },
    spot: "Prominent septal Q waves or tall R waves in the septal leads suggesting septal thickening; non-specific, confirmed only by imaging.",
    sources: ["ptbxl", "aha-2009-v"],
  },
  {
    code: "LAO/LAE", group: "muscle", care: "mention",
    me: {
      en: "The left upper chamber may be under extra strain or enlarged. Often linked to blood pressure or valve problems; worth mentioning to your doctor.",
      hinglish: "Left upar wala chamber extra dabaav mein ya bada ho sakta hai. Aksar BP ya valve ki problem se juda hota hai; doctor ko zaroor batayein.",
    },
    spot: "Broad notched P wave in II (120 ms or more) and/or a deep, wide negative terminal part of the P wave in V1.",
    sources: ["aha-2009-v"],
  },
  {
    code: "RAO/RAE", group: "muscle", care: "mention",
    me: {
      en: "The right upper chamber may be under extra strain or enlarged, which can come with lung conditions. Worth mentioning to your doctor.",
      hinglish: "Right upar wala chamber extra dabaav mein ya bada ho sakta hai, jo phephdon ki conditions ke saath ho sakta hai. Doctor ko zaroor batayein.",
    },
    spot: "Tall peaked P waves in II, III and aVF (2.5 mm or more) and/or a prominent initial positive P in V1-V2.",
    sources: ["aha-2009-v"],
  },
  {
    code: "HVOLT", group: "waves", care: "calm",
    me: {
      en: "The waves are taller than usual. Common in young, slim or athletic people; on its own it means little.",
      hinglish: "Waves normal se oonchi hain. Young, patle ya athletic logon mein aam hai; akele mein iska zyada matlab nahi.",
    },
    spot: "QRS amplitudes above the usual upper limits, without other criteria applied.",
    sources: ["ptbxl", "aha-2009-v"],
  },
  {
    code: "LVOLT", group: "waves", care: "mention",
    me: {
      en: "The waves are smaller than usual in every lead. It can come from body build or from fluid or tissue around the heart; worth mentioning to your doctor.",
      hinglish: "Har lead mein waves normal se chhoti hain. Yeh body build se, ya dil ke aas-paas fluid ya tissue se ho sakta hai; doctor ko zaroor batayein.",
    },
    spot: "QRS amplitude under 5 mm in every limb lead and under 10 mm in every chest lead.",
    sources: ["aha-2007-ii"],
  },

  // ---------------------------------------------------------------- blood supply: past damage (infarction)
  {
    code: "IMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (bottom wall) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (neeche ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in II, III and aVF, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "AMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (front wall) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (saamne ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in V1-V4, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "ASMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (front wall and the wall between the chambers) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (saamne ki deewar aur chambers ke beech ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in V1-V3 (or V1-V4), often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "ALMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (front and side walls) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (saamne aur side ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in V3-V6, I and aVL, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "LMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (side wall) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (side ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in I, aVL, V5 and V6, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "ILMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (bottom and side walls) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (neeche aur side ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in II, III, aVF, V5 and V6, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "IPMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (bottom and back walls) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (neeche aur peeche ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in II, III and aVF, with tall R waves in V1-V2 (the posterior mirror image), often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "IPLMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (bottom, back and side walls) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (neeche, peeche aur side ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in II, III, aVF and V5-V6, with tall R waves in V1-V2, often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },
  {
    code: "PMI", group: "blood-supply", care: "soon",
    me: {
      en: "There are signs that part of the heart muscle (back wall) may have been damaged by reduced blood flow at some time in the past. Only a doctor can confirm this, often with other tests; worth seeing one soon.",
      hinglish: "Aise signs hain ki dil ki muscle ka ek hissa (peeche ki deewar) kabhi pehle khoon ki kami se damage hua ho sakta hai. Isko sirf doctor confirm kar sakte hain, aksar doosre tests se; jaldi doctor ko dikhayein.",
    },
    spot: "Pathological Q waves (or QS complexes) in no standard lead directly; seen as tall broad R waves and upright T waves in V1-V2 (the mirror image), often with T-wave changes; the age of the infarct cannot be told from one ECG.",
    sources: ["uda-2018", "aha-2009-vi"],
  },

  // ---------------------------------------------------------------- blood supply: injury pattern
  {
    code: "INJAS", group: "blood-supply", care: "urgent",
    me: {
      en: "The ECG shows changes in the front-middle leads that can be seen when part of the heart muscle is short of blood. If you have chest pain, breathlessness or sweating now, seek emergency help (112).",
      hinglish: "ECG mein saamne-beech ki leads mein aise badlav dikhe jo tab dikhte hain jab dil ki muscle ke kisi hisse ko khoon kam mil raha ho. Agar abhi seene mein dard, saans phoolna ya pasina ho to turant emergency help lein (112).",
    },
    spot: "ST-segment depression (subendocardial injury pattern) in V1-V3, measured at the J point; interpret with symptoms and earlier ECGs.",
    sources: ["aha-2009-vi", "aha-2009-iv"],
  },
  {
    code: "INJAL", group: "blood-supply", care: "urgent",
    me: {
      en: "The ECG shows changes in the front-side leads that can be seen when part of the heart muscle is short of blood. If you have chest pain, breathlessness or sweating now, seek emergency help (112).",
      hinglish: "ECG mein saamne-side ki leads mein aise badlav dikhe jo tab dikhte hain jab dil ki muscle ke kisi hisse ko khoon kam mil raha ho. Agar abhi seene mein dard, saans phoolna ya pasina ho to turant emergency help lein (112).",
    },
    spot: "ST-segment depression (subendocardial injury pattern) in V3-V6, I and aVL, measured at the J point; interpret with symptoms and earlier ECGs.",
    sources: ["aha-2009-vi", "aha-2009-iv"],
  },
  {
    code: "INJIN", group: "blood-supply", care: "urgent",
    me: {
      en: "The ECG shows changes in the lower leads that can be seen when part of the heart muscle is short of blood. If you have chest pain, breathlessness or sweating now, seek emergency help (112).",
      hinglish: "ECG mein neeche ki leads mein aise badlav dikhe jo tab dikhte hain jab dil ki muscle ke kisi hisse ko khoon kam mil raha ho. Agar abhi seene mein dard, saans phoolna ya pasina ho to turant emergency help lein (112).",
    },
    spot: "ST-segment depression (subendocardial injury pattern) in II, III and aVF, measured at the J point; interpret with symptoms and earlier ECGs.",
    sources: ["aha-2009-vi", "aha-2009-iv"],
  },
  {
    code: "INJIL", group: "blood-supply", care: "urgent",
    me: {
      en: "The ECG shows changes in the lower-side leads that can be seen when part of the heart muscle is short of blood. If you have chest pain, breathlessness or sweating now, seek emergency help (112).",
      hinglish: "ECG mein neeche-side ki leads mein aise badlav dikhe jo tab dikhte hain jab dil ki muscle ke kisi hisse ko khoon kam mil raha ho. Agar abhi seene mein dard, saans phoolna ya pasina ho to turant emergency help lein (112).",
    },
    spot: "ST-segment depression (subendocardial injury pattern) in II, III, aVF, V5 and V6, measured at the J point; interpret with symptoms and earlier ECGs.",
    sources: ["aha-2009-vi", "aha-2009-iv"],
  },
  {
    code: "INJLA", group: "blood-supply", care: "urgent",
    me: {
      en: "The ECG shows changes in the side leads that can be seen when part of the heart muscle is short of blood. If you have chest pain, breathlessness or sweating now, seek emergency help (112).",
      hinglish: "ECG mein side ki leads mein aise badlav dikhe jo tab dikhte hain jab dil ki muscle ke kisi hisse ko khoon kam mil raha ho. Agar abhi seene mein dard, saans phoolna ya pasina ho to turant emergency help lein (112).",
    },
    spot: "ST-segment depression (subendocardial injury pattern) in I, aVL, V5 and V6, measured at the J point; interpret with symptoms and earlier ECGs.",
    sources: ["aha-2009-vi", "aha-2009-iv"],
  },

  // ---------------------------------------------------------------- blood supply: ischemic ST-T changes
  {
    code: "ISCAS", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the front-middle leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein saamne-beech ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in V1-V3, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISCAN", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the front leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein saamne ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in V1-V4, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISCAL", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the front-side leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein saamne-side ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in V3-V6, I and aVL, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISCIN", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the lower leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein neeche ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in II, III and aVF, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISCIL", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the lower-side leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein neeche-side ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in II, III, aVF, V5 and V6, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISCLA", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes in the side leads of the kind seen with reduced blood supply to the heart muscle. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein side ki leads mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion in I, aVL, V5 and V6, of a pattern consistent with ischemia; non-specific on its own.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ISC_", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows ST or T-wave changes of the kind seen with reduced blood supply to the heart muscle, without pointing to one area. Many things can cause them; worth seeing a doctor soon, and seek emergency help if you have chest pain now.",
      hinglish: "ECG mein ST ya T-wave ke aise badlav dikhe jo dil ki muscle ko kam khoon milne par dikhte hain, kisi ek hisse ki taraf ishaara kiye bina. Inke kai kaaran ho sakte hain; jaldi doctor ko dikhayein, aur abhi seene mein dard ho to emergency help lein.",
    },
    spot: "ST depression and/or T-wave inversion consistent with ischemia, not localised to one lead group.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "ANEUR", group: "blood-supply", care: "soon",
    me: {
      en: "The ECG shows a pattern that can be left behind when an old heart attack weakens part of the wall. Only an echo scan can tell; worth seeing a doctor soon.",
      hinglish: "ECG mein aisa pattern dikha jo purane heart attack se deewar ka hissa kamzor hone par reh jaata hai. Sirf echo test bata sakta hai; jaldi doctor ko dikhayein.",
    },
    spot: "Persistent ST elevation with Q waves in the leads of an old infarct, weeks after the event.",
    sources: ["aha-2009-vi", "ptbxl"],
  },

  // ---------------------------------------------------------------- waves and intervals
  {
    code: "LNGQT", group: "waves", care: "soon",
    me: {
      en: "The heart takes longer than usual to reset after each beat. Some medicines and low potassium or magnesium can cause this; worth seeing a doctor soon, and tell them every medicine you take.",
      hinglish: "Har beat ke baad dil ko reset hone mein normal se zyada time lag raha hai. Kuch dawaiyaan aur kam potassium ya magnesium isse kar sakte hain; jaldi doctor ko dikhayein aur apni saari dawaiyon ke baare mein batayein.",
    },
    spot: "Heart-rate-corrected QT (QTc) at or above 450 ms in men or 460 ms in women.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "QWAVE", group: "waves", care: "mention",
    me: {
      en: "Some leads show a deeper or wider first dip than usual. It can be normal or left by an old injury; worth mentioning to your doctor.",
      hinglish: "Kuch leads mein pehla dip normal se gehra ya chauda hai. Yeh normal bhi ho sakta hai ya kisi purani injury se; doctor ko zaroor batayein.",
    },
    spot: "Q waves that are wide (40 ms or more) or deep (over a quarter of the R wave) in two or more related leads.",
    sources: ["uda-2018"],
  },
  {
    code: "ABQRS", group: "waves", care: "mention",
    me: {
      en: "The main spike of the beat has an unusual shape. On its own it doesn’t say why; worth mentioning to your doctor.",
      hinglish: "Beat ke main spike ki shape thodi alag hai. Akele mein yeh kaaran nahi batata; doctor ko zaroor batayein.",
    },
    spot: "An abnormal QRS morphology not meeting a more specific statement.",
    sources: ["ptbxl"],
  },
  {
    code: "INVT", group: "waves", care: "mention",
    me: {
      en: "In some leads the T wave points the opposite way to usual. It has many causes, some harmless; worth mentioning to your doctor.",
      hinglish: "Kuch leads mein T wave ulti taraf hai. Iske kai kaaran hote hain, kuch nuksaan-deh nahi; doctor ko zaroor batayein.",
    },
    spot: "Negative T waves in leads where they are normally upright (e.g. I, II, V3-V6).",
    sources: ["aha-2009-iv"],
  },
  {
    code: "LOWT", group: "waves", care: "calm",
    me: {
      en: "The T waves are flatter than usual. Often non-specific; on its own it means little.",
      hinglish: "T waves normal se chapti hain. Aksar non-specific; akele mein iska zyada matlab nahi.",
    },
    spot: "T-wave amplitude below about 10% of the R wave in leads where T is normally clearly upright.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "TAB_", group: "waves", care: "calm",
    me: {
      en: "The T waves look a little different from usual. This is non-specific and often harmless on its own.",
      hinglish: "T waves thodi alag dikh rahi hain. Yeh non-specific hai aur akele mein aksar nuksaan-deh nahi.",
    },
    spot: "T-wave abnormality without a specific pattern (flat, low or inverted T without other criteria).",
    sources: ["aha-2009-iv", "ptbxl"],
  },
  {
    code: "NT_", group: "waves", care: "calm",
    me: {
      en: "Small changes in the T waves that don’t point to any one cause. Usually means little on its own.",
      hinglish: "T waves mein chhote badlav jo kisi ek kaaran ki taraf ishaara nahi karte. Akele mein aksar iska zyada matlab nahi.",
    },
    spot: "Non-specific T-wave changes (flattening or minor inversion) not meeting criteria for ischemia or another cause.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "NDT", group: "waves", care: "calm",
    me: {
      en: "The T waves look slightly unusual, but not in a way that points to a diagnosis. Usually means little on its own.",
      hinglish: "T waves thodi alag dikh rahi hain, par kisi diagnosis ki taraf ishaara nahi karti. Akele mein aksar iska zyada matlab nahi.",
    },
    spot: "Non-diagnostic T abnormalities: minor T changes judged not specific enough for a diagnostic statement.",
    sources: ["ptbxl"],
  },
  {
    code: "NST_", group: "waves", care: "mention",
    me: {
      en: "Small changes in the ST segment that don’t point to any one cause. Worth mentioning to your doctor.",
      hinglish: "ST segment mein chhote badlav jo kisi ek kaaran ki taraf ishaara nahi karte. Doctor ko zaroor batayein.",
    },
    spot: "Non-specific ST changes: minor ST deviation not meeting criteria for injury or ischemia.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "STD_", group: "waves", care: "mention",
    me: {
      en: "Parts of the trace sit a little lower than usual after the main spike, without a clear cause. Worth mentioning to your doctor; seek emergency help if you have chest pain now.",
      hinglish: "Main spike ke baad trace ka kuch hissa normal se thoda neeche hai, kisi saaf kaaran ke bina. Doctor ko zaroor batayein; abhi seene mein dard ho to emergency help lein.",
    },
    spot: "Non-specific ST depression at the J point, not localised to a coronary territory.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "STE_", group: "waves", care: "mention",
    me: {
      en: "Parts of the trace sit a little higher than usual after the main spike. Often a normal variant in young people; seek emergency help if you have chest pain now.",
      hinglish: "Main spike ke baad trace ka kuch hissa normal se thoda upar hai. Young logon mein aksar normal variant hota hai; abhi seene mein dard ho to emergency help lein.",
    },
    spot: "Non-specific ST elevation at the J point, e.g. early repolarisation, not meeting criteria for acute injury.",
    sources: ["aha-2009-iv", "aha-2009-vi"],
  },
  {
    code: "DIG", group: "waves", care: "mention",
    me: {
      en: "The ST segment has a scooped shape that a heart medicine called digoxin can cause. Tell your doctor which medicines you take.",
      hinglish: "ST segment ki shape katori jaisi hai, jo digoxin naam ki dil ki dawai se ho sakti hai. Doctor ko apni dawaiyon ke baare mein batayein.",
    },
    spot: "Sagging (scooped) ST depression with a short QT and flattened T waves.",
    sources: ["aha-2009-iv"],
  },
  {
    code: "EL", group: "waves", care: "mention",
    me: {
      en: "The waves have shapes that can come from salts in the blood (like potassium or calcium) being off, or from some medicines. A blood test can check; worth mentioning to your doctor.",
      hinglish: "Waves ki shape aisi hai jo khoon mein salts (jaise potassium ya calcium) ke upar-neeche hone se, ya kuch dawaiyon se ho sakti hai. Blood test se check hota hai; doctor ko zaroor batayein.",
    },
    spot: "ST-T and QT changes compatible with electrolyte abnormality or drug effect (e.g. peaked T in high potassium, U waves in low potassium, short QT in high calcium).",
    sources: ["aha-2009-iv"],
  },
];
