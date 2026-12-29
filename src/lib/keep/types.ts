/**
 * What "My heart" keeps in this browser. Schema version 1 (IndexedDB database `cardiosense-keep`, version 1):
 *   profiles  { id, name, self?, createdAt }                       keyPath id
 *   readings  ReadingMeta (light: what the timeline needs)          keyPath id, index profileId
 *   analyses  { id, analysis }  (the whole API answer, signal too)  keyPath id
 * Readings and their analyses are split so the timeline never loads megabytes of signal.
 * Version 2 adds the watch diary, split the same way (a version 1 database gains the two stores and keeps the rest):
 *   strips    StripMeta (light)                         keyPath id, index profileId
 *   stripData { id, strip }  (the whole API answer)     keyPath id
 * Version 3 adds heart experiments, which hold only which reading lies on which side, never a reading's numbers:
 *   experiments Experiment                              keyPath id, index profileId
 */
import type { Analysis, Call, DiagnosisStatus } from "../cardiosense/types";
import type { StripMeta, WatchStrip } from "../watch/types";

export const SCHEMA_VERSION = 3;
export const EXPORT_KIND = "cardiosense-my-heart";

export interface Profile {
  id: string;
  name: string;
  /** The default profile, made for the person themselves. Shown as "Me" in their language while not renamed. */
  self?: boolean;
  createdAt: string;
}

export type SymptomTag = "palpitations" | "dizziness" | "tiredness" | "breathlessness" | "chestPain" | "fainting";

export interface SymptomNote {
  tags: SymptomTag[];
  text: string;
  updatedAt: string;
}

export type ReadingSource =
  | { kind: "demo"; name: string }
  | { kind: "upload"; name: string }
  /** A photo, scan or PDF of a paper ECG, read by the photo reader. */
  | { kind: "photo"; name: string }
  | { kind: "example"; name?: string }
  | { kind: "import"; name?: string };

/** The few facts of a reading the timeline and compare lists show, worked out once when it is saved. */
export interface ReadingSummary {
  status: DiagnosisStatus;
  model: { name: string; version: string } | null;
  likely: { code: string; name: string; probability: number }[];
  cantTell: number;
  /** Serious findings it could not settle, by name (absent before 29 Dec 2026). */
  unsettled?: string[];
  hr: number | null;
  qrs: number | null;
  /** Fridericia where present, else Bazett. */
  qtc: number | null;
  seconds: number;
  leads: number;
}

export interface ReadingMeta {
  id: string;
  profileId: string;
  title: string;
  source: ReadingSource;
  /** ISO date-time the reading was saved here. */
  savedAt: string;
  /** "YYYY-MM-DD" when the person knows when it was recorded. */
  recordedAt: string | null;
  summary: ReadingSummary;
  note: SymptomNote | null;
  /** Size of the stored analysis, for the storage line (with the kept photo, when there is one). */
  bytes: number;
  /** A photo reading whose picture was kept on this device: its size. */
  photoBytes?: number;
}

/** The picture of a photo reading, kept only when the person chose to. A data URL, so memory and IndexedDB store it
 * alike; never part of the export file. */
export interface KeptPhoto {
  dataUrl: string;
  type: string;
  name: string;
  bytes: number;
}

export interface StoredAnalysis {
  id: string;
  analysis: Analysis;
  photo?: KeptPhoto | null;
}

export interface SavedReading {
  meta: ReadingMeta;
  analysis: Analysis;
  photo?: KeptPhoto | null;
}

/** One question a person asks their own heart, and the readings laid on each side of it (keep/experiment.ts has the rules). */
export interface Experiment {
  id: string;
  profileId: string;
  measure: "hr" | "qtc";
  /** The two sides in the person's words, each finishing "my heart is faster …": "after coffee", "without it". */
  sides: [string, string];
  /** Readings wanted on each side, fixed when it starts. */
  each: number;
  /** "pairs": one of each on the same day, compared day by day. "groups": different days, compared as two groups. */
  design: "pairs" | "groups";
  createdAt: string;
  /** "r:<reading id>" or "s:<strip id>" to its side, or to null when it was left out. */
  cards: Record<string, 0 | 1 | null>;
  /** When the numbers were turned over; until then nothing is compared. */
  openedAt: string | null;
  /** The sorting was changed after the numbers had been seen. */
  touched?: true;
}

/** The one-file export. Importing it back restores everything in it. */
export interface ExportFile {
  kind: typeof EXPORT_KIND;
  schema: number;
  exportedAt: string;
  profiles: Profile[];
  readings: (ReadingMeta & { analysis: Analysis; photo?: KeptPhoto })[];
  /** From schema 2: the watch strips. Files from schema 1 have none. */
  strips?: (StripMeta & { strip: WatchStrip })[];
  /** From schema 3: heart experiments. */
  experiments?: Experiment[];
}

export type { Call };
