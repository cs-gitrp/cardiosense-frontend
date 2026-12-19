"use client";
import { useId, useState } from "react";
import { Check, Phone, Siren } from "lucide-react";
import { SYMPTOM_TAGS, needsEmergency } from "@/lib/keep/store";
import type { SymptomNote, SymptomTag } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";

/** Chest pain, fainting or trouble breathing: the 112 advice comes before anything else on the screen. */
export function EmergencyHelp({ className }: { className?: string }) {
  const t = useT();
  return (
    <div role="alert" data-testid="emergency" className={cn("flex items-start gap-3 rounded-[14px] border border-[color:var(--heart-line)] bg-heart-soft px-5 py-4", className)}>
      <Siren size={20} className="mt-0.5 shrink-0 text-heart" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium text-ink">{t("keep.symptoms.emergencyTitle")}</p>
        <p className="mt-0.5 text-sm text-ink-2">{t("keep.symptoms.emergencyBody")}</p>
        <a href="tel:112" className="btn-primary mt-3"><Phone size={15} aria-hidden /> {t("keep.symptoms.call")}</a>
      </div>
    </div>
  );
}

/** The symptom chips, read-only (timeline, saved reading header). */
export function SymptomChips({ note }: { note: SymptomNote | null }) {
  const t = useT();
  if (!note || (!note.tags.length && !note.text)) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {note.tags.map((tag) => (
        <span key={tag} className={cn("chip", needsEmergency([tag]) && "border-[color:var(--heart-line)] text-ink")}>
          {t(`keep.symptoms.${tag}`)}
        </span>
      ))}
      {note.text && <span className="min-w-0 break-words text-xs italic text-ink-2">“{note.text}”</span>}
    </span>
  );
}

/** One tap per symptom, saved straight away; free text saved with its button. Emergency help first when needed.
 * Holds its own state from the note it starts with: give it a `key` per reading. */
export function SymptomEditor({ note, onSave, heading = true, emergencyAtStart = true }: {
  note: SymptomNote | null; onSave: (tags: SymptomTag[], text: string) => Promise<unknown>; heading?: boolean;
  /** False where the page already shows emergency help at its top for the saved note. */
  emergencyAtStart?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [tags, setTags] = useState<SymptomTag[]>(note?.tags ?? []);
  const [text, setText] = useState(note?.text ?? "");
  const [savedText, setSavedText] = useState(note?.text ?? "");
  const [flash, setFlash] = useState(false);
  const [touched, setTouched] = useState(false);

  const toggle = (tag: SymptomTag) => {
    const next = tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag];
    setTags(next);
    setTouched(true);
    void onSave(next, savedText);
  };
  const saveText = async () => {
    await onSave(tags, text);
    setSavedText(text);
    setFlash(true);
    setTimeout(() => setFlash(false), 2000);
  };

  return (
    <div className="space-y-3">
      {needsEmergency(tags, text) && (touched || emergencyAtStart) && <EmergencyHelp />}
      {heading && <h2 className="font-display text-lg font-semibold text-ink">{t("keep.symptoms.title")}</h2>}
      <p className="text-sm text-ink-2" id={`${id}-hint`}>{t("keep.symptoms.hint")}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-describedby={`${id}-hint`}>
        {SYMPTOM_TAGS.map((tag) => {
          const on = tags.includes(tag);
          return (
            <button key={tag} type="button" aria-pressed={on} onClick={() => toggle(tag)}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                on ? "border-[color:var(--heart-line)] bg-heart-soft text-ink" : "border-line bg-surface text-ink-2 hover:text-ink")}>
              {on && <Check size={14} aria-hidden className="text-heart" />}
              {t(`keep.symptoms.${tag}`)}
            </button>
          );
        })}
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-text`} className="block text-sm font-medium text-ink">{t("keep.symptoms.noteLabel")}</label>
        <textarea id={`${id}-text`} className="field min-h-[72px]" maxLength={1000} value={text} placeholder={t("keep.symptoms.notePlaceholder")}
          onChange={(e) => { setText(e.target.value); setTouched(true); }} />
        <div className="flex items-center gap-3">
          <button type="button" className="btn-secondary" disabled={text === savedText} onClick={() => void saveText()}>{t("keep.symptoms.saveNote")}</button>
          <span aria-live="polite" className="text-sm text-ink-3">{flash ? t("keep.symptoms.saved") : ""}</span>
        </div>
      </div>
    </div>
  );
}
