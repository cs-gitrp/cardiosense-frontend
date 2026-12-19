"use client";
/** When a reading was recorded. A date moves it to its place on the strip; an empty one puts it back on the day it was saved. */
import { useState } from "react";
import { useT } from "@/lib/i18n/useT";
import { todayIso } from "./useKeep";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function WhenForm({ value, onSave, onCancel }: { value: string | null; onSave: (date: string | null) => Promise<unknown>; onCancel: () => void }) {
  const t = useT(), [date, setDate] = useState(value ?? ""), [busy, setBusy] = useState(false), today = todayIso(), ok = DATE.test(date) && date <= today;
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!ok) return; setBusy(true); void onSave(date).finally(() => setBusy(false)); }}>
      <label htmlFor="keep-when">{t(value ? "keep.reading.recordedHint" : "keep.strip.dateBody")}</label>
      <input id="keep-when" data-autofocus type="date" className="field kp-date-field" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      <div className="kp-dialog-acts">
        {value && <button type="button" className="btn-ghost" onClick={() => void onSave(null)}>{t("keep.reading.clearDate")}</button>}
        <button type="button" className="btn-secondary" onClick={onCancel}>{t("keep.profiles.cancel")}</button>
        <button type="submit" className="btn-primary" disabled={!ok || busy}>{t("keep.strip.dateSave")}</button>
      </div>
    </form>
  );
}
