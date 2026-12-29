"use client";
/** Old printouts, many at once, into My heart: chosen together, read one after another (a minute or two each), each
 *  with its own row: what it is, how the reading went, the date it was recorded (from the printout when it shows one),
 *  and whether to keep it. Nothing is saved until the person says so; a refused picture says why and is not kept. */
import "./photobatch.css";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, FileText, Pause, Play, Square, Upload, X } from "lucide-react";
import { answerOf } from "@/lib/cardiosense/answer";
import { lostBeats } from "@/lib/see";
import { PHOTO_EXT } from "@/lib/cardiosense/photo";
import { MAX_BATCH, minutesLeft, usePhotoBatch, type Item, type Reader } from "@/lib/keep/photoBatch";
import type { Profile } from "@/lib/keep/types";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { Now } from "@/components/reading/Now";
import { ProfileChoice } from "./Profiles";
import { fileToKept } from "./SaveToKeep";
import { formatDay, mutate, todayIso } from "./useKeep";

const SKIP: Record<string, string> = { format: "not a photo or PDF", too_large: "over 20 MB", many: `more than ${MAX_BATCH} in one go` };

export function PhotoBatch({ profiles, profileId, onProfile, initialFiles, read }: {
  profiles: Profile[]; profileId: string; onProfile: (id: string) => void; initialFiles?: File[] | null; read?: Reader;
}) {
  const t = useT();
  const { batch, dispatch, stopCurrent } = usePhotoBatch(read, todayIso());
  const [keepPictures, setKeepPictures] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const took = useRef(false);
  useEffect(() => { if (initialFiles?.length && !took.current) { took.current = true; dispatch({ t: "add", files: initialFiles }); } }, [initialFiles, dispatch]);
  const items = batch.items, left = minutesLeft(batch);
  const reading = items.find((x) => x.status === "reading");
  const done = items.filter((x) => x.status === "read" || x.status === "refused" || x.status === "failed").length;
  const toSave = items.filter((x) => x.keep && x.status === "read" && !x.savedId);
  const saved = items.filter((x) => x.savedId).length;
  const undated = toSave.filter((x) => x.dateOther && !x.date).length;
  const busy = items.some((x) => x.status === "waiting" || x.status === "reading");
  const who = profiles.find((p) => p.id === profileId);
  const whose = !who || who.id === "self" ? "your" : `${who.name}'s`;

  const save = async () => {
    setSaving(true); setProblem(null);
    try {
      for (const x of toSave) {
        const photo = keepPictures ? await fileToKept(x.file) : null;
        const meta = await mutate((s) => s.save({
          analysis: x.analysis!, title: x.file.name.replace(/\.[^.]+$/, "") || "Printout", source: { kind: "photo", name: x.file.name },
          profileId, recordedAt: x.date || null, photo,
        }));
        dispatch({ t: "saved", id: x.id, savedId: meta.id });
      }
    } catch {
      setProblem("Some could not be saved: this device may be out of space. The ones marked saved are in My heart.");
    } finally { setSaving(false); }
  };

  return (
    <div className="pb">
      <section className="pb-pick" aria-labelledby="pb-whose">
        <p id="pb-whose" className="pb-label">Whose printouts are these?</p>
        <ProfileChoice profiles={profiles} value={profileId} onChange={onProfile} label="Whose printouts are these?" />
      </section>

      <div className="pb-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); dispatch({ t: "add", files: Array.from(e.dataTransfer.files) }); }}>
        <Upload size={22} aria-hidden />
        <p><b>Choose photos, scans or PDFs of paper ECGs</b><span>Up to {MAX_BATCH} at a time, each up to 20 MB. They are read one after another, about a minute or two each; the server keeps none of them.</span></p>
        <button type="button" className="btn-primary" onClick={() => input.current?.click()}>Choose printouts</button>
        <input ref={input} type="file" multiple hidden accept={PHOTO_EXT.join(",")} onChange={(e) => { dispatch({ t: "add", files: Array.from(e.target.files ?? []) }); e.target.value = ""; }} />
      </div>

      {batch.skipped.length > 0 && (
        <p className="pb-skip" role="status">Not added: {batch.skipped.map((x) => `${x.name} (${SKIP[x.why]})`).join(", ")}.</p>
      )}

      {items.length > 0 && (
        <>
          <div className="pb-bar" aria-live="polite">
            <p className="pb-progress">
              <b>{done} of {items.length} read</b>
              {busy && (left != null ? <span> · about {left} minute{left === 1 ? "" : "s"} left</span> : <span> · the first takes a minute or two</span>)}
              {batch.paused && <span> · paused</span>}
            </p>
            {busy && (batch.paused
              ? <button type="button" className="btn-secondary" onClick={() => dispatch({ t: "pause", paused: false })}><Play size={15} aria-hidden /> Carry on</button>
              : <button type="button" className="btn-secondary" onClick={() => dispatch({ t: "pause", paused: true })}><Pause size={15} aria-hidden /> Stop after this one</button>)}
            {reading && <button type="button" className="btn-ghost" onClick={stopCurrent}><Square size={14} aria-hidden /> Stop this one now</button>}
          </div>

          <Now />
          <ol className="pb-list">{items.map((x) => <Row key={x.id} x={x} t={t} dispatch={dispatch} />)}</ol>

          <section className="pb-save" aria-labelledby="pb-save-h">
            <h2 id="pb-save-h" className="title-item">{saved && !toSave.length ? `Saved ${saved} to ${whose} timeline` : `Into ${whose} timeline`}</h2>
            <p className="pb-fine">Each is saved with the date you set, in date order on the timeline; one without a date goes in by the day it was saved. Readings from photos are read with caution, and each says so.</p>
            {undated > 0 && <p className="pb-undated" role="status">{undated === 1 ? "One still needs" : `${undated} still need`} you to say which date the printout means; saved without one, it goes in by the day it was saved.</p>}
            <label className="pb-check"><input type="checkbox" checked={keepPictures} onChange={(e) => setKeepPictures(e.target.checked)} /> Keep each picture with its reading, on this device</label>
            <div className="pb-acts">
              <button type="button" className="btn-primary" disabled={!toSave.length || saving} onClick={() => void save()}>
                <Check size={16} aria-hidden /> {saving ? "Saving…" : toSave.length ? `Save ${toSave.length} to My heart` : "Nothing to save yet"}
              </button>
              {saved > 0 && <Link href={`/my-heart?p=${encodeURIComponent(profileId)}`} className="pen-link">Open the timeline</Link>}
            </div>
            {problem && <p role="alert" className="pb-problem">{problem}</p>}
          </section>
        </>
      )}
    </div>
  );
}

function Row({ x, t, dispatch }: { x: Item; t: (k: Key, s?: Record<string, string | number>) => string; dispatch: ReturnType<typeof usePhotoBatch>["dispatch"] }) {
  const thumb = useMemo(() => (x.file.type.startsWith("image/") ? URL.createObjectURL(x.file) : null), [x.file]);
  useEffect(() => () => { if (thumb) URL.revokeObjectURL(thumb); }, [thumb]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (x.status !== "reading") return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [x.status]);
  const a = x.analysis, head = a ? answerOf(a.diagnosis, a.safety, lostBeats(a)).head : null;
  const caution = a?.diagnosis?.status === "caution";
  return (
    <li className="pb-row" data-status={x.status}>
      <span className="pb-thumb" aria-hidden>{thumb ? <img src={thumb} alt="" /> : <FileText size={22} />}</span>
      <div className="pb-what">
        <p className="pb-name">{x.file.name}</p>
        <p className="pb-state">
          {x.status === "waiting" && (x.notBefore ? "Waiting: the reading service asked us to slow down for a moment" : "Waiting")}
          {x.status === "reading" && `Reading… ${Math.max(0, Math.round((now - (x.started ?? now)) / 1000))} s`}
          {x.status === "read" && <><b>{head}</b>{caution && <span className="pb-caution">read with caution</span>}{x.savedId && <span className="pb-saved"><Check size={13} aria-hidden /> saved</span>}</>}
          {x.status === "refused" && x.refusal && <>Not read: {t(`photo.why.${x.refusal.code}.cause` as Key)} Not kept.</>}
          {x.status === "failed" && <>{x.error} <button type="button" className="pen-link" onClick={() => dispatch({ t: "retry", id: x.id })}>Try again</button></>}
        </p>
      </div>
      {x.status === "read" && !x.savedId && (
        <div className="pb-keep">
          {x.dateOther ? (
            <fieldset className="pb-ambig"><legend>The printout says {x.dateText}: which is it?</legend>
              {[x.dateFirst!, x.dateOther].map((d) => (
                <label key={d}><input type="radio" name={`d-${x.id}`} checked={x.date === d} onChange={() => dispatch({ t: "set", id: x.id, date: d })} /> {formatDay(d)}</label>
              ))}
            </fieldset>
          ) : (
            <label className="pb-date">Recorded on <input type="date" value={x.date} max={todayIso()} onChange={(e) => dispatch({ t: "set", id: x.id, date: e.target.value })} />{x.dateText && x.date && <small>from the printout</small>}</label>
          )}
          <label className="pb-check"><input type="checkbox" checked={x.keep} onChange={(e) => dispatch({ t: "set", id: x.id, keep: e.target.checked })} /> Keep</label>
        </div>
      )}
      {x.savedId && <Link href={`/my-heart/r/${encodeURIComponent(x.savedId)}`} className="pen-link pb-open">Open in My heart</Link>}
      {(x.status === "waiting" || x.status === "failed" || x.status === "refused") && (
        <button type="button" className="pb-x" aria-label={`Remove ${x.file.name}`} onClick={() => dispatch({ t: "remove", id: x.id })}><X size={16} aria-hidden /></button>
      )}
    </li>
  );
}
