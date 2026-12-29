/**
 * Before your appointment: the questions a person takes to the doctor. Suggested by the server from the reading;
 * the person may edit them. Edits are kept only for a reading saved in My heart, on this device (localStorage, next
 * to the saved reading's id), so the doctor's page can print them. Nothing goes to the server.
 */
import type { Analysis } from "../cardiosense/types";
import { lostBeats, type LostBeats } from "../see";
import { guardAnswer, readingFacts } from "./facts";
import type { AppointmentResult } from "./types";

export const MAX_QUESTIONS = 8;
export const MAX_QUESTION_CHARS = 300;
const PREFIX = "cs-guide-questions:";

export interface KeptQuestions {
  questions: string[];
  savedAt: string;
}

/** The suggested questions that pass the page's locked-facts check, as plain text. */
export function suggested(res: AppointmentResult, a: Analysis): string[] {
  return res.questions
    .filter((q) => guardAnswer(q.plain, readingFacts(a, { citations: q.citations })).ok)
    .map((q) => q.plain);
}

/** Beats seen going missing in the trace: a sharper question than "the model calls this possible". */
export const lostQuestion = (l: LostBeats) => `On the trace, ${l.lost === 1 ? "one" : l.lost} of the ${l.of} signals from the upper chambers ${l.lost === 1 ? "has" : "have"} no beat after ${l.lost === 1 ? "it" : "them"}. Could you check this ECG for a heart block (AV block)?`;

/** The list as it is shown: what a safety rule asked for, then the lost beats, then the rest; and which of them to ask first. */
export function askInOrder(res: AppointmentResult, a: Analysis): { all: string[]; first: string[] } {
  const ok = new Set(suggested(res, a)), lost = lostBeats(a);
  const rule = res.questions.filter((q) => ok.has(q.plain) && /^(?:today|unsettled|child)\b/.test(q.based_on ?? "")).map((q) => q.plain);
  const rest = res.questions.filter((q) => ok.has(q.plain) && !rule.includes(q.plain) && !(lost && /:[23]AVB$/.test(q.based_on ?? ""))).map((q) => q.plain);
  const first = lost ? [...rule, lostQuestion(lost)] : rule;
  return { all: [...first, ...rest].slice(0, MAX_QUESTIONS), first };
}

export function cleanQuestions(list: string[]): string[] {
  return list.map((q) => q.trim().slice(0, MAX_QUESTION_CHARS)).filter(Boolean).slice(0, MAX_QUESTIONS);
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadQuestions(readingId: string): KeptQuestions | null {
  try {
    const raw = storage()?.getItem(PREFIX + readingId);
    if (!raw) return null;
    const v = JSON.parse(raw) as KeptQuestions;
    return Array.isArray(v?.questions) ? { questions: cleanQuestions(v.questions.filter((q) => typeof q === "string")), savedAt: String(v.savedAt ?? "") } : null;
  } catch {
    return null;
  }
}

export function saveQuestions(readingId: string, questions: string[], now = new Date()): void {
  try {
    storage()?.setItem(PREFIX + readingId, JSON.stringify({ questions: cleanQuestions(questions), savedAt: now.toISOString() }));
  } catch {
    /* storage full or blocked: the edits stay on screen */
  }
}

export function forgetQuestions(readingId: string): void {
  try {
    storage()?.removeItem(PREFIX + readingId);
  } catch {
    /* nothing to do */
  }
}
