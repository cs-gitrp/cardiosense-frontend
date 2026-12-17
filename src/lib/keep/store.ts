/**
 * The rules of "My heart": profiles, saved readings, symptom notes, export, import and delete. Pure logic over a
 * KeepBackend, so it is tested in memory and runs on IndexedDB in the browser. Nothing here talks to a server.
 */
import type { Analysis } from "../cardiosense/types";
import type { KeepBackend, Op } from "./backend";
import {
  EXPORT_KIND,
  SCHEMA_VERSION,
  type ExportFile,
  type Profile,
  type ReadingMeta,
  type ReadingSource,
  type ReadingSummary,
  type SavedReading,
  type StoredAnalysis,
  type SymptomNote,
  type SymptomTag,
} from "./types";

export const SELF_NAME = "Me";
export const SELF_ID = "self";
export const MAX_NAME = 40;
export const MAX_NOTE = 1000;
export const SYMPTOM_TAGS: readonly SymptomTag[] = ["palpitations", "dizziness", "tiredness", "breathlessness", "chestPain", "fainting"];

export type KeepErrorCode = "nameEmpty" | "nameLong" | "nameTaken" | "noProfile" | "notFound" | "badFile" | "newerFile" | "badDate";
export class KeepError extends Error {
  constructor(public code: KeepErrorCode, message = code) {
    super(message);
    this.name = "KeepError";
  }
}

const defaultId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const num = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v);

/** The facts the timeline needs, taken from the analysis once. */
export function summarize(a: Analysis): ReadingSummary {
  const d = a.diagnosis;
  const read = d.status === "ok" || d.status === "caution";
  const m = a.measurements ?? { ok: false };
  return {
    status: d.status,
    model: d.model ? { name: d.model.name, version: d.model.version } : null,
    likely: read
      ? d.statements.filter((s) => s.call === "likely").sort((x, y) => y.probability - x.probability)
        .map((s) => ({ code: s.code, name: s.name, probability: s.probability }))
      : [],
    cantTell: read ? d.statements.filter((s) => s.call === "can't tell").length : 0,
    hr: m.ok ? num(m.heart_rate_bpm) : null,
    qrs: m.ok ? num(m.qrs_ms) : null,
    qtc: m.ok ? num(m.qtc_fridericia_ms) ?? num(m.qtc_bazett_ms) : null,
    seconds: a.summary?.seconds ?? 0,
    leads: a.summary?.leads_present?.length ?? 0,
  };
}

/** Newest first: the recorded date where known, otherwise when it was saved. */
export function dateKey(r: Pick<ReadingMeta, "recordedAt" | "savedAt">): number {
  return r.recordedAt ? Date.parse(`${r.recordedAt}T12:00:00`) : Date.parse(r.savedAt);
}
export const byNewest = (a: ReadingMeta, b: ReadingMeta) => dateKey(b) - dateKey(a) || Date.parse(b.savedAt) - Date.parse(a.savedAt);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function checkDate(d: string | null | undefined): string | null {
  if (d == null || d === "") return null;
  if (!DATE.test(d) || Number.isNaN(Date.parse(`${d}T12:00:00`))) throw new KeepError("badDate");
  return d;
}

export function cleanNote(tags: SymptomTag[], text: string, now: Date): SymptomNote | null {
  const t = SYMPTOM_TAGS.filter((x) => tags.includes(x));
  const s = text.trim().slice(0, MAX_NOTE);
  return t.length || s ? { tags: t, text: s, updatedAt: now.toISOString() } : null;
}

/** Chest pain and fainting can be an emergency: those notes put the 112 advice before anything else. */
export function needsEmergency(tags: readonly SymptomTag[] | null | undefined): boolean {
  return !!tags && (tags.includes("chestPain") || tags.includes("fainting"));
}

// ── import checks ────────────────────────────────────────────────

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string" && x.length > 0;

export function looksLikeAnalysis(x: unknown): x is Analysis {
  if (!isObj(x)) return false;
  const d = x.diagnosis, disp = x.display, m = x.measurements, s = x.summary;
  return isObj(d) && typeof d.status === "string" && Array.isArray(d.statements)
    && isObj(disp) && typeof disp.fs === "number" && Array.isArray(disp.leads) && Array.isArray(disp.signal)
    && isObj(m) && isObj(s);
}

function readSource(x: unknown): ReadingSource {
  if (isObj(x) && ["demo", "upload", "example", "import"].includes(String(x.kind))) {
    return { kind: x.kind, name: typeof x.name === "string" ? x.name : undefined } as ReadingSource;
  }
  return { kind: "import" };
}

export interface ImportResult { profiles: number; readings: number; skipped: number }

// ── the store ────────────────────────────────────────────────────

export class KeepStore {
  constructor(
    readonly backend: KeepBackend,
    private now: () => Date = () => new Date(),
    private newId: () => string = defaultId,
  ) {}

  get persistent() { return this.backend.persistent; }

  /** Every profile, oldest first. There is always at least one: "Me" is made on first use. */
  async profiles(): Promise<Profile[]> {
    const list = await this.backend.all<Profile>("profiles");
    if (list.length) return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));
    // a fixed id: two first visits at once (two tabs, two components) write the same record, never two "Me"s
    const me: Profile = { id: SELF_ID, name: SELF_NAME, self: true, createdAt: this.now().toISOString() };
    await this.backend.write([{ store: "profiles", put: me }]);
    return [me];
  }

  private async checkName(name: string, except?: string): Promise<string> {
    const n = name.trim().replace(/\s+/g, " ");
    if (!n) throw new KeepError("nameEmpty");
    if (n.length > MAX_NAME) throw new KeepError("nameLong");
    const taken = (await this.backend.all<Profile>("profiles")).some((p) => p.id !== except && p.name.toLowerCase() === n.toLowerCase());
    if (taken) throw new KeepError("nameTaken");
    return n;
  }

  async addProfile(name: string): Promise<Profile> {
    await this.profiles();
    const p: Profile = { id: this.newId(), name: await this.checkName(name), createdAt: this.now().toISOString() };
    await this.backend.write([{ store: "profiles", put: p }]);
    return p;
  }

  async renameProfile(id: string, name: string): Promise<Profile> {
    const p = await this.backend.get<Profile>("profiles", id);
    if (!p) throw new KeepError("noProfile");
    const next = { ...p, name: await this.checkName(name, id) };
    await this.backend.write([{ store: "profiles", put: next }]);
    return next;
  }

  /** Deletes the profile and every reading in it. If it was the last one, a fresh "Me" takes its place. */
  async deleteProfile(id: string): Promise<{ readings: number }> {
    const p = await this.backend.get<Profile>("profiles", id);
    if (!p) throw new KeepError("noProfile");
    const mine = (await this.backend.all<ReadingMeta>("readings")).filter((r) => r.profileId === id);
    const ops: Op[] = [{ store: "profiles", del: id }];
    for (const r of mine) ops.push({ store: "readings", del: r.id }, { store: "analyses", del: r.id });
    await this.backend.write(ops);
    await this.profiles();
    return { readings: mine.length };
  }

  /** The timeline: one profile's readings (or all), newest first. Light records only. */
  async readings(profileId?: string): Promise<ReadingMeta[]> {
    const all = await this.backend.all<ReadingMeta>("readings");
    return all.filter((r) => !profileId || r.profileId === profileId).sort(byNewest);
  }

  async reading(id: string): Promise<SavedReading | null> {
    const meta = await this.backend.get<ReadingMeta>("readings", id);
    if (!meta) return null;
    const a = await this.backend.get<StoredAnalysis>("analyses", id);
    return a ? { meta, analysis: a.analysis } : null;
  }

  async save(input: { analysis: Analysis; title: string; source: ReadingSource; profileId: string; recordedAt?: string | null; note?: SymptomNote | null }): Promise<ReadingMeta> {
    const p = await this.backend.get<Profile>("profiles", input.profileId);
    if (!p) throw new KeepError("noProfile");
    const id = this.newId();
    const json = JSON.stringify(input.analysis);
    const meta: ReadingMeta = {
      id,
      profileId: p.id,
      title: input.title.trim() || "ECG",
      source: input.source,
      savedAt: this.now().toISOString(),
      recordedAt: checkDate(input.recordedAt),
      summary: summarize(input.analysis),
      note: input.note ?? null,
      bytes: json.length,
    };
    await this.backend.write([
      { store: "readings", put: meta },
      { store: "analyses", put: { id, analysis: input.analysis } },
    ]);
    return meta;
  }

  private async update(id: string, change: (m: ReadingMeta) => ReadingMeta): Promise<ReadingMeta> {
    const m = await this.backend.get<ReadingMeta>("readings", id);
    if (!m) throw new KeepError("notFound");
    const next = change(m);
    await this.backend.write([{ store: "readings", put: next }]);
    return next;
  }

  setNote(id: string, tags: SymptomTag[], text: string) {
    return this.update(id, (m) => ({ ...m, note: cleanNote(tags, text, this.now()) }));
  }

  async setRecordedAt(id: string, date: string | null) {
    const d = checkDate(date);
    return this.update(id, (m) => ({ ...m, recordedAt: d }));
  }

  async moveReading(id: string, profileId: string) {
    if (!(await this.backend.get<Profile>("profiles", profileId))) throw new KeepError("noProfile");
    return this.update(id, (m) => ({ ...m, profileId }));
  }

  /** Deletes one reading and hands it back, so the screen can offer undo. */
  async deleteReading(id: string): Promise<SavedReading> {
    const r = await this.reading(id);
    if (!r) throw new KeepError("notFound");
    await this.backend.write([{ store: "readings", del: id }, { store: "analyses", del: id }]);
    return r;
  }

  async restore(r: SavedReading): Promise<void> {
    const ops: Op[] = [
      { store: "readings", put: r.meta },
      { store: "analyses", put: { id: r.meta.id, analysis: r.analysis } },
    ];
    // its profile may have gone in the meantime: bring it back to the first one rather than lose it
    if (!(await this.backend.get<Profile>("profiles", r.meta.profileId))) {
      const first = (await this.profiles())[0];
      ops[0] = { store: "readings", put: { ...r.meta, profileId: first.id } };
    }
    await this.backend.write(ops);
  }

  async exportAll(): Promise<ExportFile> {
    const [profiles, metas, analyses] = await Promise.all([
      this.profiles(),
      this.backend.all<ReadingMeta>("readings"),
      this.backend.all<StoredAnalysis>("analyses"),
    ]);
    const byId = new Map(analyses.map((a) => [a.id, a.analysis]));
    return {
      kind: EXPORT_KIND,
      schema: SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      profiles,
      readings: metas.sort(byNewest).filter((m) => byId.has(m.id)).map((m) => ({ ...m, analysis: byId.get(m.id)! })),
    };
  }

  /** Adds what the file holds. Same ids replace (re-importing a file never doubles it); nothing is deleted. */
  async importAll(file: unknown): Promise<ImportResult> {
    if (!isObj(file) || file.kind !== EXPORT_KIND || !Array.isArray(file.profiles) || !Array.isArray(file.readings)) {
      throw new KeepError("badFile");
    }
    if (typeof file.schema !== "number" || file.schema > SCHEMA_VERSION) throw new KeepError("newerFile");
    const existing = await this.backend.all<Profile>("profiles");
    const ops: Op[] = [];
    const profileIds = new Set(existing.map((p) => p.id));
    let profiles = 0, readings = 0, skipped = 0;
    for (const raw of file.profiles) {
      if (!isObj(raw) || !isStr(raw.id) || !isStr(raw.name)) { skipped++; continue; }
      const p: Profile = {
        id: raw.id, name: raw.name.trim().slice(0, MAX_NAME) || SELF_NAME,
        createdAt: isStr(raw.createdAt) ? raw.createdAt : this.now().toISOString(),
        ...(raw.self === true ? { self: true } : {}),
      };
      // the same person exported from elsewhere: keep the name that's here
      const clash = existing.find((e) => e.id !== p.id && e.name.toLowerCase() === p.name.toLowerCase());
      if (clash) p.name = `${p.name} (2)`;
      ops.push({ store: "profiles", put: p });
      if (!profileIds.has(p.id)) profiles++;
      profileIds.add(p.id);
    }
    for (const raw of file.readings) {
      if (!isObj(raw) || !isStr(raw.id) || !isStr(raw.profileId) || !profileIds.has(raw.profileId) || !looksLikeAnalysis(raw.analysis)) {
        skipped++;
        continue;
      }
      const analysis = raw.analysis;
      let recordedAt: string | null = null;
      try { recordedAt = checkDate(raw.recordedAt as string | null); } catch { recordedAt = null; }
      const note = isObj(raw.note) && Array.isArray(raw.note.tags)
        ? cleanNote(raw.note.tags as SymptomTag[], typeof raw.note.text === "string" ? raw.note.text : "", new Date(isStr(raw.note.updatedAt) ? raw.note.updatedAt : this.now()))
        : null;
      const meta: ReadingMeta = {
        id: raw.id,
        profileId: raw.profileId,
        title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : "ECG",
        source: readSource(raw.source),
        savedAt: isStr(raw.savedAt) && !Number.isNaN(Date.parse(raw.savedAt)) ? raw.savedAt : this.now().toISOString(),
        recordedAt,
        summary: summarize(analysis),
        note,
        bytes: JSON.stringify(analysis).length,
      };
      ops.push({ store: "readings", put: meta }, { store: "analyses", put: { id: meta.id, analysis } });
      readings++;
    }
    await this.backend.write(ops);
    await this.profiles();
    return { profiles, readings, skipped };
  }

  /** Everything gone, in one step. A fresh "Me" is made the next time profiles are asked for. */
  async deleteAll(): Promise<void> {
    await this.backend.write([
      { store: "profiles", clear: true },
      { store: "readings", clear: true },
      { store: "analyses", clear: true },
    ]);
  }

  async usage(): Promise<{ readings: number; bytes: number }> {
    const all = await this.backend.all<ReadingMeta>("readings");
    return { readings: all.length, bytes: all.reduce((s, r) => s + (r.bytes || 0) + 600, 0) };
  }
}

/** "1.2 MB", "340 KB". */
export function formatBytes(b: number): string {
  if (b < 1e6) return `${Math.max(1, Math.round(b / 1000))} KB`;
  return `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;
}
