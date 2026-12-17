"use client";
import { useRef, useState } from "react";
import { Plus, User } from "lucide-react";
import { KeepError, MAX_NAME } from "@/lib/keep/store";
import type { Profile } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";
import { useProfileName } from "./useKeep";

/** Pick one person. A radio group of buttons that wraps on a phone; arrow keys move the choice. */
export function ProfileChoice({ profiles, value, onChange, label, counts }: {
  profiles: Profile[]; value: string | null; onChange: (id: string) => void; label: string; counts?: Record<string, number>;
}) {
  const name = useProfileName();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = Math.max(0, profiles.findIndex((p) => p.id === value));
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (idx + d + profiles.length) % profiles.length;
    onChange(profiles[n].id);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={key} className="flex flex-wrap gap-2">
      {profiles.map((p, i) => {
        const on = i === idx;
        return (
          <button key={p.id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
            onClick={() => onChange(p.id)}
            className={cn("inline-flex max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              on ? "border-[color:var(--heart-line)] bg-heart-soft text-ink" : "border-line bg-surface text-ink-2 hover:text-ink")}>
            <User size={14} aria-hidden className={on ? "text-heart" : "text-ink-3"} />
            <span className="truncate">{name(p)}</span>
            {counts && <span className="font-mono text-xs text-ink-3">{counts[p.id] ?? 0}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** One name field, with the store's rules said in words. */
export function NameForm({ initial = "", submitLabel, onSubmit, onCancel }: {
  initial?: string; submitLabel: string; onSubmit: (name: string) => Promise<unknown>; onCancel?: () => void;
}) {
  const t = useT();
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await onSubmit(v);
    } catch (x) {
      const code = x instanceof KeepError ? x.code : null;
      setErr(code === "nameEmpty" ? t("keep.profiles.nameEmpty") : code === "nameLong" ? t("keep.profiles.nameLong", { n: MAX_NAME })
        : code === "nameTaken" ? t("keep.profiles.nameTaken") : t("keep.save.failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <label className="block text-sm font-medium text-ink" htmlFor="keep-name">{t("keep.profiles.nameLabel")}</label>
      <input id="keep-name" data-autofocus className="field" value={v} maxLength={MAX_NAME + 10} autoComplete="off"
        placeholder={t("keep.profiles.namePlaceholder")} onChange={(e) => setV(e.target.value)}
        aria-invalid={!!err} aria-describedby={err ? "keep-name-err" : undefined} />
      {err && <p id="keep-name-err" role="alert" className="text-sm text-heart">{err}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>{t("keep.profiles.cancel")}</button>}
        <button type="submit" className="btn-primary" disabled={busy}><Plus size={15} aria-hidden className={initial ? "hidden" : undefined} />{submitLabel}</button>
      </div>
    </form>
  );
}
