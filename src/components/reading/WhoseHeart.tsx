"use client";
/** An optional question beside an upload: the age and sex of whoever the ECG is from. Both change the limits a reading is
 *  held to, and an ECG from a child isn't read by models built on adults. Leaving it empty is always fine. */
import { useId, useState } from "react";
import type { Who } from "@/lib/cardiosense/client";
import { useT } from "@/lib/i18n/useT";
import "./who.css";

/** What was typed as an age: a number of years, nothing, or something that isn't an age. */
export function readAge(v: string): { years: number | null; bad: boolean } {
  const s = v.trim().replace(",", ".");
  if (!s) return { years: null, bad: false };
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= 120 ? { years: n, bad: false } : { years: null, bad: true };
}

export function WhoseHeart({ age, sex, bad, onAge, onSex }: { age: string; sex: NonNullable<Who["sex"]> | null; bad: boolean; onAge: (v: string) => void; onSex: (v: Who["sex"]) => void }) {
  const t = useT(), id = useId(), help = useId(), sexId = useId();
  return (
    <fieldset className="who">
      <legend>{t("upload.who.title")}</legend>
      <div className="who-in">
        <label className="who-age" htmlFor={id}>
          <span>{t("upload.who.age")}</span>
          <span><input id={id} inputMode="decimal" autoComplete="off" value={age} size={3} aria-invalid={bad} aria-describedby={help} onChange={(e) => onAge(e.target.value)} /> {t("upload.who.years")}</span>
        </label>
        <div className="who-sex" role="group" aria-labelledby={sexId}>
          <span id={sexId}>{t("upload.who.sex")}</span>
          <span>
            {(["female", "male"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={sex === s} onClick={() => onSex(sex === s ? null : s)}>{t(`upload.who.${s}`)}</button>
            ))}
          </span>
        </div>
        <p id={help} className="who-help" role={bad ? "alert" : undefined} data-bad={bad || undefined}>{bad ? t("upload.who.ageBad") : t("upload.who.hint")}</p>
      </div>
    </fieldset>
  );
}

/** On a reading of a recording nobody put an age to: it was held to adult limits, and saying whose heart it is reads it again. */
export function SayWhose({ onAgain }: { onAgain: (w: Who) => void }) {
  const t = useT(), [open, setOpen] = useState(false), [age, setAge] = useState(""), [sex, setSex] = useState<Who["sex"]>(null);
  const said = readAge(age);
  return (
    <form className="say-whose" onSubmit={(e) => { e.preventDefault(); if (!said.bad && (said.years !== null || sex)) onAgain({ age: said.years, sex }); }}>
      <p>{t("upload.who.unsaid")} {!open && <button type="button" onClick={() => setOpen(true)}>{t("upload.who.say")}</button>}</p>
      {open && <><WhoseHeart age={age} sex={sex ?? null} bad={said.bad} onAge={setAge} onSex={setSex} /><button type="submit" className="btn-primary" disabled={said.bad || (said.years === null && !sex)}>{t("upload.who.again")}</button></>}
    </form>
  );
}
