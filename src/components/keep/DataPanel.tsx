"use client";
import { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { KeepError, formatBytes } from "@/lib/keep/store";
import { useT } from "@/lib/i18n/useT";
import { Dialog } from "./Dialog";
import { mutate, todayIso, useKeepQuery } from "./useKeep";

/** Export, import and delete-all, with how much this browser holds. */
export function DataPanel({ onMessage }: { onMessage: (m: string) => void }) {
  const t = useT();
  const usage = useKeepQuery((s) => s.usage(), []);
  const file = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const exportAll = async () => {
    const data = await mutate((s) => s.exportAll());
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `cardiosense-my-heart-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    try {
      const json = JSON.parse(await f.text());
      const r = await mutate((s) => s.importAll(json));
      onMessage(`${t("keep.data.imported", { p: r.profiles, r: r.readings + r.strips })}${r.skipped ? ` ${t("keep.data.skipped", { s: r.skipped })}` : ""}`);
    } catch (e) {
      setErr(e instanceof KeepError && e.code === "newerFile" ? t("keep.data.newerFile") : t("keep.data.badFile"));
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const u = usage.state === "ready" ? usage.data : null;
  const line = !u ? "" : u.readings === 0 ? t("keep.data.usageNone")
    : u.readings === 1 ? t("keep.data.usageOne", { size: formatBytes(u.bytes) }) : t("keep.data.usage", { n: u.readings, size: formatBytes(u.bytes) });

  return (
    <section aria-labelledby="keep-data-h" className="panel space-y-4 p-5">
      <div>
        <h2 id="keep-data-h" className="font-display text-lg font-semibold text-ink">{t("keep.data.title")}</h2>
        <p className="mt-1 text-sm text-ink-2" data-testid="usage">{line}</p>
      </div>
      <div className="grid gap-3">
        <div className="space-y-1.5">
          <button type="button" className="btn-secondary w-full" onClick={() => void exportAll()} disabled={!u || (u.readings === 0 && u.strips === 0)}>
            <Download size={15} aria-hidden /> {t("keep.data.export")}
          </button>
          <p className="text-xs text-ink-3">{t("keep.data.exportHint")}</p>
        </div>
        <div className="space-y-1.5">
          <button type="button" className="btn-secondary w-full" onClick={() => file.current?.click()}>
            <Upload size={15} aria-hidden /> {t("keep.data.import")}
          </button>
          <input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => void importFile(e.target.files?.[0])} />
          <p className="text-xs text-ink-3">{t("keep.data.importHint")}</p>
        </div>
        <div className="space-y-1.5">
          <button type="button" className="btn-secondary w-full" onClick={() => setConfirm(true)}>
            <Trash2 size={15} aria-hidden /> {t("keep.data.deleteAll")}
          </button>
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-heart">{err}</p>}
      {confirm && (
        <Dialog title={t("keep.data.deleteAllTitle")} onClose={() => setConfirm(false)}>
          <p className="text-sm text-ink-2">{t("keep.data.deleteAllBody")}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" data-autofocus onClick={() => setConfirm(false)}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              await mutate((s) => s.deleteAll());
              setConfirm(false);
              onMessage(t("keep.data.deletedAll"));
            }}>{t("keep.data.deleteAll")}</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
