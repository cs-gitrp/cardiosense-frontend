/**
 * Everyday heart habits: general guidance for every adult, never tied to a finding, no medicines, no doses.
 * Words live in i18n/rooms/learn.ts (learn.habits.<id>); the numbers each tip quotes and the pages they come from
 * live here. Every URL was opened and checked on 17 Dec 2026 (heart.org blocks scripted fetches but loads in a
 * browser). Numbers are exactly as the cited page states them.
 */
export interface HabitSource {
  org: "WHO" | "ICMR-NIN" | "AHA" | "MoHFW / WHO India";
  title: string;
  url: string;
}

export const HABIT_SOURCES = {
  whoActivity: { org: "WHO", title: "Physical activity (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity" },
  whoDiet: { org: "WHO", title: "Healthy diet (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/healthy-diet" },
  nin: { org: "ICMR-NIN", title: "Let's Commit to Better Health & Adopt the Dietary Guidelines for Indians (2024 booklet)", url: "https://nin.res.in/downloads/DGI_Booklet_English_CMYK.pdf" },
  ahaSleep: { org: "AHA", title: "Sleep", url: "https://www.heart.org/en/healthy-living/healthy-lifestyle/sleep" },
  ahaStressHeart: { org: "AHA", title: "Stress and Heart Health", url: "https://www.heart.org/en/healthy-living/healthy-lifestyle/stress-management/stress-and-heart-health" },
  ahaStress: { org: "AHA", title: "Stress Management", url: "https://www.heart.org/en/healthy-living/healthy-lifestyle/stress-management" },
  ahaMind: { org: "AHA", title: "Mental health is important to overall health, and heart disease prevention and treatment (2021)", url: "https://newsroom.heart.org/news/mental-health-is-important-to-overall-health-and-heart-disease-prevention-and-treatment" },
  ahaWellbeing: { org: "AHA", title: "Mental Health and Well-being", url: "https://www.heart.org/en/healthy-living/healthy-lifestyle/mental-health-and-wellbeing" },
  whoTobacco: { org: "WHO", title: "Tobacco and nicotine (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/tobacco" },
  whoQuit: { org: "WHO", title: "Tobacco: health benefits of smoking cessation", url: "https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation" },
  slt: { org: "MoHFW / WHO India", title: "Smokeless Tobacco and Public Health in India: Executive Summary", url: "https://cdn.who.int/media/docs/default-source/searo/india/health-topic-pdf/smokeless-tobacco-and-public-health-in-india.pdf" },
  whoAlcohol: { org: "WHO", title: "Alcohol (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/alcohol" },
  whoAlcoholSafe: { org: "WHO", title: "No level of alcohol consumption is safe for our health (2023)", url: "https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health" },
  whoBp: { org: "WHO", title: "Hypertension (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/hypertension" },
  whoDiabetes: { org: "WHO", title: "Diabetes (fact sheet)", url: "https://www.who.int/news-room/fact-sheets/detail/diabetes" },
} satisfies Record<string, HabitSource>;

export type HabitSourceId = keyof typeof HABIT_SOURCES;
export type HabitId = "move" | "food" | "sleep" | "stress" | "positive" | "tobacco" | "alcohol" | "numbers";

export interface Habit {
  id: HabitId;
  /** Locked values for the text's {slots}, quoted from the sources. */
  slots: Record<string, string>;
  sources: HabitSourceId[];
}

export const HABITS: Habit[] = [
  { id: "move", slots: { min: "150", daily: "30-45" }, sources: ["whoActivity", "nin"] },
  { id: "food", slots: { veg: "400", salt: "5" }, sources: ["whoDiet", "nin"] },
  { id: "sleep", slots: { hours: "7-9", hoursIndia: "6-8" }, sources: ["nin", "ahaSleep"] },
  { id: "stress", slots: {}, sources: ["ahaStressHeart", "ahaStress"] },
  { id: "positive", slots: {}, sources: ["ahaMind", "ahaWellbeing"] },
  { id: "tobacco", slots: {}, sources: ["whoTobacco", "whoQuit", "slt"] },
  { id: "alcohol", slots: {}, sources: ["whoAlcohol", "whoAlcoholSafe", "nin"] },
  { id: "numbers", slots: { bp: "140/90" }, sources: ["whoBp", "whoDiabetes"] },
];
