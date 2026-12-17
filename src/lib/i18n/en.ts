/** English. Every key here must exist in hinglish.ts (the type checker enforces it). {name} marks a locked slot:
 * numbers and finding names are filled in by code, never translated. */
export const en = {
  shell: {
    skip: "Skip to content",
    tagline: "A study lab for your heart",
    menuOpen: "Open menu",
    menuClose: "Close menu",
    disclaimer: "A research demonstration, not a medical device. Every reading must be checked by a qualified clinician.",
  },
  nav: {
    read: "Read an ECG",
    learn: "Learn",
    myHeart: "My heart",
    riskLab: "Risk Lab",
    evidence: "Evidence",
  },
  lens: {
    label: "Lens",
    me: "Me",
    learner: "Learner",
    clinician: "Clinician",
    meHint: "Plain words: what it means for you",
    learnerHint: "How to spot it yourself, with real examples",
    clinicianHint: "Every number, its method and its measured error",
  },
  theme: { label: "Theme", system: "Match my device", light: "Light", dark: "Dark" },
  lang: { label: "Language", en: "English", hinglish: "Hinglish" },
  footer: {
    use: "Use it",
    open: "Open source",
    backend: "Backend and models",
    website: "This website",
    limits: "What CardioSense won't do",
  },
};
export type Messages = typeof en;
