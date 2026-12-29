/**
 * The rules of "My heart": profiles, saved readings, symptom notes, export, import and delete. Pure logic over a
 * KeepBackend, so it is tested in memory and runs on IndexedDB in the browser. Nothing here talks to a server.
 */
import { redFlag } from "./redflags";
import { answerOf } from "../cardiosense/answer";
import { withDoubts } from "../cardiosense/safety";
import type { Analysis } from "../cardiosense/types";
import { stripMoment, summarizeStrip } from "../watch/strip";
import type { BeatTest, SavedStrip, StoredStrip, StripMeta, WatchStrip } from "../watch/types";
import type { KeepBackend, Op } from "./backend";
import { readExperiment } from "./experiment";
import {
  EXPORT_KIND,
  SCHEMA_VERSION,
  type Experiment,
  type ExportFile,
  type KeptPhoto,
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

export type KeepErrorCode = "nameEmpty" | "nameLong" | "nameTaken" | "noProfile" | "notFound" | "badFile" | "newerFile" | "badDate" | "badExperiment";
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
  const m = a.measurements ?? { ok: false }, doubt = new Set(withDoubts(a).measurements?.check ?? []);
  const open = answerOf(d, a.safety).unsettled.map((f) => f.name);
  return {
    status: d.status,
    model: d.model ? { name: d.model.name, version: d.model.version } : null,
    likely: read
      ? d.statements.filter((s) => s.call === "likely").sort((x, y) => y.probability - x.probability)
        .map((s) => ({ code: s.code, name: s.name, probability: s.probability }))
      : [],
    cantTell: read ? d.statements.filter((s) => s.call === "can't tell").length : 0,
    ...(open.length ? { unsettled: open } : {}),
    hr: m.ok && !doubt.has("heart_rate_bpm") ? num(m.heart_rate_bpm) : null,
    qrs: m.ok && !doubt.has("qrs_ms") ? num(m.qrs_ms) : null,
    qtc: m.ok && !doubt.has("qtc_fridericia_ms") ? num(m.qtc_fridericia_ms) ?? num(m.qtc_bazett_ms) : null,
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

const EMERGENCY_TAGS: readonly SymptomTag[] = ["chestPain", "fainting", "breathlessness"];

/** Chest pain, fainting and trouble breathing can be an emergency, tapped or typed: those notes put the 112 advice
 * before anything else. The same symptoms the guide answers with 112. */
export function needsEmergency(tags: readonly SymptomTag[] | null | undefined, text?: string | null): boolean {
  return !!tags?.some((tag) => EMERGENCY_TAGS.includes(tag)) || redFlag(text) !== null;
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
  if (isObj(x) && ["demo", "upload", "photo", "example", "import"].includes(String(x.kind))) {
    return { kind: x.kind, name: typeof x.name === "string" ? x.name : undefined } as ReadingSource;
  }
  return { kind: "import" };
}

export interface ImportResult { profiles: number; readings: number; strips: number; experiments: number; skipped: number }

/** The parts of a watch strip the diary relies on; anything less is skipped on import. */
export function looksLikeStrip(x: unknown): x is WatchStrip {
  if (!isObj(x)) return false;
  const w = x.watch, b = x.beats, d = x.display;
  return typeof x.file === "string" && typeof x.vendor === "string" && typeof x.seconds === "number"
    && isObj(w) && typeof w.kind === "string" && isObj(b) && Array.isArray(b.list) && isObj(b.counts)
    && isObj(x.rate) && isObj(x.noise) && isObj(x.rhythm) && isObj(d) && typeof d.fs === "number" && Array.isArray(d.signal);
}

function readBeatTest(x: unknown): BeatTest | null {
  if (!isObj(x)) return null;
  const ok = ["pvcSe", "pvcPpv", "pacSe", "pacPpv"].every((k) => typeof x[k] === "number" && Number.isFinite(x[k] as number));
  return ok && isStr(x.test) && isStr(x.model) ? (x as unknown as BeatTest) : null;
}

/** The same recording, whichever import it came in. */
const stripKey = (s: Pick<StripMeta, "vendor" | "recorded" | "file">) => `${s.vendor}|${s.recorded ?? ""}|${s.file}`;
export const byStripNewest = (a: StripMeta, b: StripMeta) => stripMoment(b) - stripMoment(a) || b.file.localeCompare(a.file);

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
  async deleteProfile(id: string): Promise<{ readings: number; strips: number }> {
    const p = await this.backend.get<Profile>("profiles", id);
    if (!p) throw new KeepError("noProfile");
    const mine = (await this.backend.all<ReadingMeta>("readings")).filter((r) => r.profileId === id);
    const strips = (await this.backend.all<StripMeta>("strips")).filter((r) => r.profileId === id);
    const ops: Op[] = [{ store: "profiles", del: id }];
    for (const r of mine) ops.push({ store: "readings", del: r.id }, { store: "analyses", del: r.id });
    for (const r of strips) ops.push({ store: "strips", del: r.id }, { store: "stripData", del: r.id });
    for (const e of await this.experiments(id)) ops.push({ store: "experiments", del: e.id });
    await this.backend.write(ops);
    await this.profiles();
    return { readings: mine.length, strips: strips.length };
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
    return a ? { meta, analysis: a.analysis, photo: a.photo ?? null } : null;
  }

  async save(input: {
    analysis: Analysis; title: string; source: ReadingSource; profileId: string; recordedAt?: string | null; note?: SymptomNote | null;
    /** A photo reading's picture, only when the person chose to keep it. */
    photo?: KeptPhoto | null;
  }): Promise<ReadingMeta> {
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
      bytes: json.length + (input.photo?.dataUrl.length ?? 0),
      ...(input.photo ? { photoBytes: input.photo.bytes } : {}),
    };
    const stored: StoredAnalysis = input.photo ? { id, analysis: input.analysis, photo: input.photo } : { id, analysis: input.analysis };
    await this.backend.write([
      { store: "readings", put: meta },
      { store: "analyses", put: stored },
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

  /** Removes a kept photo from a reading; the reading and its traced lines stay. */
  async forgetPhoto(id: string): Promise<ReadingMeta> {
    const [m, a] = await Promise.all([this.backend.get<ReadingMeta>("readings", id), this.backend.get<StoredAnalysis>("analyses", id)]);
    if (!m || !a) throw new KeepError("notFound");
    const { photoBytes: _kept, ...rest } = m;
    void _kept;
    const next: ReadingMeta = { ...rest, bytes: JSON.stringify(a.analysis).length };
    await this.backend.write([{ store: "readings", put: next }, { store: "analyses", put: { id, analysis: a.analysis } }]);
    return next;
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
      { store: "analyses", put: r.photo ? { id: r.meta.id, analysis: r.analysis, photo: r.photo } : { id: r.meta.id, analysis: r.analysis } },
    ];
    // its profile may have gone in the meantime: bring it back to the first one rather than lose it
    if (!(await this.backend.get<Profile>("profiles", r.meta.profileId))) {
      const first = (await this.profiles())[0];
      ops[0] = { store: "readings", put: { ...r.meta, profileId: first.id } };
    }
    await this.backend.write(ops);
  }

  /** Everything in one file. Kept photos only when asked for (`photos`): they are large, and a picture of a printout can
   *  show a name, so the person chooses each time. */
  async exportAll(opts: { photos?: boolean } = {}): Promise<ExportFile> {
    const [profiles, metas, analyses] = await Promise.all([
      this.profiles(),
      this.backend.all<ReadingMeta>("readings"),
      this.backend.all<StoredAnalysis>("analyses"),
    ]);
    const byId = new Map(analyses.map((a) => [a.id, a.analysis]));
    const photoOf = new Map(analyses.filter((a) => a.photo).map((a) => [a.id, a.photo!]));
    return {
      kind: EXPORT_KIND,
      schema: SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      profiles,
      // an import works its sizes out again, so the kept photo's size simply stays out
      readings: metas.sort(byNewest).filter((m) => byId.has(m.id)).map((m) => {
        const { photoBytes: _kept, ...rest } = m;
        void _kept;
        const photo = opts.photos ? photoOf.get(m.id) : undefined;
        return { ...rest, analysis: byId.get(m.id)!, ...(photo ? { photo } : {}) };
      }),
      strips: await this.exportStrips(),
      experiments: await this.experiments(),
    };
  }

  private async exportStrips(): Promise<(StripMeta & { strip: WatchStrip })[]> {
    const [metas, data] = await Promise.all([this.backend.all<StripMeta>("strips"), this.backend.all<StoredStrip>("stripData")]);
    const byId = new Map(data.map((d) => [d.id, d.strip]));
    return metas.sort(byStripNewest).filter((m) => byId.has(m.id)).map((m) => ({ ...m, strip: byId.get(m.id)! }));
  }

  // ── the watch diary ─────────────────────────────────────────────

  /** One profile's watch strips (or all), newest first. Light records only. */
  async strips(profileId?: string): Promise<StripMeta[]> {
    const all = await this.backend.all<StripMeta>("strips");
    return all.filter((s) => !profileId || s.profileId === profileId).sort(byStripNewest);
  }

  async strip(id: string): Promise<SavedStrip | null> {
    const meta = await this.backend.get<StripMeta>("strips", id);
    if (!meta) return null;
    const d = await this.backend.get<StoredStrip>("stripData", id);
    return d ? { meta, strip: d.strip } : null;
  }

  /**
   * Saves the strips one import brought, for one person. A strip already here (same file, same recording time,
   * same watch maker) is replaced, keeping its id and its symptom note, so importing the same export twice never
   * doubles the diary.
   */
  async saveStrips(profileId: string, strips: WatchStrip[], beatTest: BeatTest | null): Promise<{ added: number; replaced: number; ids: string[] }> {
    if (!(await this.backend.get<Profile>("profiles", profileId))) throw new KeepError("noProfile");
    const mine = (await this.backend.all<StripMeta>("strips")).filter((s) => s.profileId === profileId);
    const byKey = new Map(mine.map((m) => [stripKey(m), m]));
    const ops: Op[] = [];
    let added = 0, replaced = 0;
    const ids: string[] = [];
    const savedAt = this.now().toISOString();
    for (const s of strips) {
      const old = byKey.get(stripKey({ vendor: s.vendor, recorded: s.recorded ?? null, file: s.file }));
      const id = old?.id ?? this.newId();
      const meta = summarizeStrip(s, { id, profileId, savedAt, note: old?.note ?? null, beatTest });
      byKey.set(stripKey(meta), meta);
      ops.push({ store: "strips", put: meta }, { store: "stripData", put: { id, strip: s } });
      ids.push(id);
      if (old) replaced++; else added++;
    }
    await this.backend.write(ops);
    return { added, replaced, ids };
  }

  private async updateStrip(id: string, change: (m: StripMeta) => StripMeta): Promise<StripMeta> {
    const m = await this.backend.get<StripMeta>("strips", id);
    if (!m) throw new KeepError("notFound");
    const next = change(m);
    await this.backend.write([{ store: "strips", put: next }]);
    return next;
  }

  setStripNote(id: string, tags: SymptomTag[], text: string) {
    return this.updateStrip(id, (m) => ({ ...m, note: cleanNote(tags, text, this.now()) }));
  }

  async moveStrip(id: string, profileId: string) {
    if (!(await this.backend.get<Profile>("profiles", profileId))) throw new KeepError("noProfile");
    return this.updateStrip(id, (m) => ({ ...m, profileId }));
  }

  async deleteStrip(id: string): Promise<SavedStrip> {
    const s = await this.strip(id);
    if (!s) throw new KeepError("notFound");
    await this.backend.write([{ store: "strips", del: id }, { store: "stripData", del: id }]);
    return s;
  }

  async restoreStrip(s: SavedStrip): Promise<void> {
    let meta = s.meta;
    if (!(await this.backend.get<Profile>("profiles", meta.profileId))) meta = { ...meta, profileId: (await this.profiles())[0].id };
    await this.backend.write([{ store: "strips", put: meta }, { store: "stripData", put: { id: meta.id, strip: s.strip } }]);
  }

  // ── heart experiments ───────────────────────────────────────────

  /** One profile's experiments (or all), newest first. */
  async experiments(profileId?: string): Promise<Experiment[]> {
    const all = await this.backend.all<Experiment>("experiments");
    return all.filter((e) => !profileId || e.profileId === profileId).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  }

  async startExperiment(input: Pick<Experiment, "profileId" | "measure" | "sides" | "each" | "design">): Promise<Experiment> {
    if (!(await this.backend.get<Profile>("profiles", input.profileId))) throw new KeepError("noProfile");
    const e = readExperiment({ ...input, createdAt: this.now().toISOString(), cards: {}, openedAt: null });
    if (!e || e.sides[0].toLowerCase() === e.sides[1].toLowerCase()) throw new KeepError("badExperiment");
    const made: Experiment = { id: this.newId(), profileId: input.profileId, ...e };
    await this.backend.write([{ store: "experiments", put: made }]);
    return made;
  }

  private async changeExperiment(id: string, change: (e: Experiment) => Experiment): Promise<Experiment> {
    const e = await this.backend.get<Experiment>("experiments", id);
    if (!e) throw new KeepError("notFound");
    const next = change(e);
    await this.backend.write([{ store: "experiments", put: next }]);
    return next;
  }

  /** Lays a reading on a side, leaves it out (null), or picks it up again (undefined). Not while the numbers are showing. */
  layCard(id: string, ref: string, side: 0 | 1 | null | undefined) {
    return this.changeExperiment(id, (e) => {
      if (e.openedAt) throw new KeepError("badExperiment");
      const { [ref]: _was, ...cards } = e.cards;
      void _was;
      return { ...e, cards: side === undefined ? cards : { ...cards, [ref]: side } };
    });
  }

  /** The numbers are turned over; the time is kept, and the sorting is closed. */
  openExperiment(id: string) {
    return this.changeExperiment(id, (e) => ({ ...e, openedAt: e.openedAt ?? this.now().toISOString() }));
  }

  /** Back to sorting after the numbers were seen, which the answer will say from now on. */
  reopenExperiment(id: string) {
    return this.changeExperiment(id, (e) => (e.openedAt ? { ...e, openedAt: null, touched: true } : e));
  }

  /** Deletes the question and its sorting, never the readings, and hands it back for undo. */
  async deleteExperiment(id: string): Promise<Experiment> {
    const e = await this.backend.get<Experiment>("experiments", id);
    if (!e) throw new KeepError("notFound");
    await this.backend.write([{ store: "experiments", del: id }]);
    return e;
  }

  async restoreExperiment(e: Experiment): Promise<void> {
    const home = (await this.backend.get<Profile>("profiles", e.profileId)) ? e.profileId : (await this.profiles())[0].id;
    await this.backend.write([{ store: "experiments", put: { ...e, profileId: home } }]);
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
      // a kept picture comes back only as a picture or PDF of sensible size: never anything else smuggled into a file
      const photo = keptPhotoOf(raw.photo);
      if (photo) { meta.bytes += photo.dataUrl.length; meta.photoBytes = photo.bytes; }
      ops.push({ store: "readings", put: meta }, { store: "analyses", put: photo ? { id: meta.id, analysis, photo } : { id: meta.id, analysis } });
      readings++;
    }
    let strips = 0;
    for (const raw of Array.isArray(file.strips) ? file.strips : []) {
      if (!isObj(raw) || !isStr(raw.id) || !isStr(raw.profileId) || !profileIds.has(raw.profileId) || !looksLikeStrip(raw.strip)) {
        skipped++;
        continue;
      }
      const note = isObj(raw.note) && Array.isArray(raw.note.tags)
        ? cleanNote(raw.note.tags as SymptomTag[], typeof raw.note.text === "string" ? raw.note.text : "", new Date(isStr(raw.note.updatedAt) ? raw.note.updatedAt : this.now()))
        : null;
      const savedAt = isStr(raw.savedAt) && !Number.isNaN(Date.parse(raw.savedAt)) ? raw.savedAt : this.now().toISOString();
      const meta = summarizeStrip(raw.strip, { id: raw.id, profileId: raw.profileId, savedAt, note, beatTest: readBeatTest(raw.beatTest) });
      ops.push({ store: "strips", put: meta }, { store: "stripData", put: { id: meta.id, strip: raw.strip } });
      strips++;
    }
    let experiments = 0;
    for (const raw of Array.isArray(file.experiments) ? file.experiments : []) {
      const e = readExperiment(raw);
      if (!e || !isObj(raw) || !isStr(raw.id) || !isStr(raw.profileId) || !profileIds.has(raw.profileId)) { skipped++; continue; }
      ops.push({ store: "experiments", put: { id: raw.id, profileId: raw.profileId, ...e } });
      experiments++;
    }
    await this.backend.write(ops);
    await this.profiles();
    return { profiles, readings, strips, experiments, skipped };
  }

  /** Everything gone, in one step. A fresh "Me" is made the next time profiles are asked for. */
  async deleteAll(): Promise<void> {
    await this.backend.write([
      { store: "profiles", clear: true },
      { store: "readings", clear: true },
      { store: "analyses", clear: true },
      { store: "strips", clear: true },
      { store: "stripData", clear: true },
      { store: "experiments", clear: true },
    ]);
  }

  async usage(): Promise<{ readings: number; strips: number; experiments: number; bytes: number; photos: number }> {
    const all = await this.backend.all<ReadingMeta>("readings");
    const strips = await this.backend.all<StripMeta>("strips");
    return {
      readings: all.length,
      strips: strips.length,
      experiments: (await this.experiments()).length,
      photos: all.filter((r) => r.photoBytes).length,
      bytes: all.reduce((s, r) => s + (r.bytes || 0) + 600, 0) + strips.reduce((s, r) => s + (r.bytes || 0) + 600, 0),
    };
  }
}

/** A kept picture from an import file, if it is one: an image or PDF data URL under 30 MB, with its name and type. */
export function keptPhotoOf(x: unknown): KeptPhoto | null {
  if (!isObj(x) || !isStr(x.dataUrl) || !isStr(x.type) || !isStr(x.name) || typeof x.bytes !== "number") return null;
  if (!/^data:(image\/(png|jpeg|webp|heic|heif)|application\/pdf);base64,/.test(x.dataUrl) || x.dataUrl.length > 40_000_000) return null;
  if (!/^(image\/|application\/pdf)/.test(x.type)) return null;
  return { dataUrl: x.dataUrl, type: x.type, name: x.name.slice(0, 200), bytes: Math.max(0, Math.round(x.bytes)) };
}

/** "1.2 MB", "340 KB". */
export function formatBytes(b: number): string {
  if (b < 1e6) return `${Math.max(1, Math.round(b / 1000))} KB`;
  return `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;
}
