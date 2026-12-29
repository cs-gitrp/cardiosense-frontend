/**
 * The guide (CardioBot) API, as the backend answers it (`api/guide.py`, `ml/cardiosense_ml/guide/pipeline.py`).
 * Nothing is stored on the server: the browser sends the reading (or a demo reading's id) and the whole conversation
 * with every message.
 */
import type { Lens } from "../prefs/prefs";

export type GuideRole = "user" | "assistant";
export interface GuideMessage {
  role: GuideRole;
  content: string;
}

/** The waves the server knows; "" lets the server say "the trace" when the client could not tell. */
export type Wave = "P" | "PR" | "QRS" | "ST" | "T" | "QT" | "U" | "between" | "noise" | "";

export interface Tapped {
  lead: string;
  t_ms: number | null;
  wave: Wave;
}

export type GuideLanguage = "auto" | "en" | "hinglish";

export interface ChatRequest {
  reading_id?: string;
  reading?: Record<string, unknown>;
  messages: GuideMessage[];
  lens: Lens;
  language: GuideLanguage;
  tapped?: Tapped;
  /** The site path the person is on, so CardioBot can help with that page. */
  page?: string;
}

export interface Source {
  id?: string;
  title?: string;
  ref?: string;
  url?: string;
  org?: string;
}

export type CitationKind = "reading" | "finding" | "library" | "glossary" | "habit" | "model_card" | "criteria" | "site" | "safety";

export interface Citation {
  ref: number;
  kind: CitationKind | string;
  field?: string;
  code?: string;
  id?: string;
  label?: string;
  value?: string;
  call?: string;
  probability?: string;
  url?: string;
  bundle?: string;
  version?: string;
  rule?: string;
  /** A fixed safety rule's own sentence, as it stands in the answer (kind "safety"). */
  says?: string;
  sources?: Source[];
}

export interface FollowUp {
  kind: "symptoms" | "medicines" | string;
  question: string;
  chips: string[];
}

export interface GuideFlags {
  red_flag: boolean;
  refused: boolean;
  fallback_used: boolean;
  follow_up: boolean;
  off_topic: boolean;
  injection: boolean;
  not_configured: boolean;
  /** The fixed safety rules found something in this reading, and their sentences come first (absent from older servers). */
  safety_first?: boolean;
  /** What kind of help an emergency answer is about (absent from older servers: the heart). */
  care?: "self_harm" | "collapse" | "stroke" | "heart" | string | null;
}

export type AnswerKind = "answer" | "emergency" | "refusal" | "follow_up" | "off_topic" | "greeting";

export interface GuideAnswer {
  kind: AnswerKind;
  answer: string;
  citations: Citation[];
  follow_up: FollowUp | null;
  chips: string[];
  language: "en" | "hinglish";
  detected_language?: string;
  flags: GuideFlags;
  provider?: { provider: string; model: string } | null;
}

export interface GuideStatus {
  configured: boolean;
  models: { provider: string; model: string }[];
}

export interface AppointmentQuestion {
  text: string;
  plain: string;
  based_on: string;
  citations: Citation[];
}

export interface AppointmentResult {
  language: "en" | "hinglish";
  questions: AppointmentQuestion[];
  note: string;
}
