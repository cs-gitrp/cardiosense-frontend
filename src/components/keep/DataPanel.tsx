"use client";
import { useRef, useState } from "react";
import { KeepError, formatBytes } from "@/lib/keep/store";
import { useT } from "@/lib/i18n/useT";
import { SharedLinks, stillOpen, useMyShares } from "@/components/share/ShareReading";
import { stopLinks } from "@/lib/share/share";
import { Dialog } from "./Dialog";
import { mutate, todayIso, useKeepQuery } from "./useKeep";

/** What is kept, each kind named apart: "10 readings, 28 watch strips and 2 experiments". Empty when there is nothing. */
function counted(t: ReturnType<typeof useT>, r: { readings: number; strips: number; experiments: number }): string {
  const parts = ([["reading", r.readings], ["strip", r.strips], ["experiment", r.experiments]] as const).filter(([, n]) => n > 0).map(([k, n]) => (n === 1 ? t(`keep.data.${k}`) : t(`keep.data.${k}s`, { n })));
  const last = parts.pop() ?? "";
  return parts.length ? t("keep.data.andStrips", { r: parts.join(", "), s: last }) : last;
}

/** Bringing an exported file back in, from the data panel or from an empty strip. */
export function useBackup(onMessage: (m: string) => void) {
  const t = useT();
  const file = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const take = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    try {
      const json = JSON.parse(await f.text());
      const r = await mutate((s) => s.importAll(json));
      const got = counted(t, r) || t("keep.data.readings", { n: 0 });
      const added = r.profiles === 0 ? t("keep.data.imported", { r: got }) : t("keep.data.importedWith", { r: got, p: r.profiles === 1 ? t("keep.data.person") : t("keep.data.people", { n: r.profiles }) });
      onMessage(r.skipped ? `${added} ${t("keep.data.skipped", { s: r.skipped })}` : added);
    } catch (e) {
      setErr(e instanceof KeepError && e.code === "newerFile" ? t("keep.data.newerFile") : t("keep.data.badFile"));
    } finally {
      if (file.current) file.current.value = "";
    }
  };
  return {
    open: () => file.current?.click(),
    problem: err && <p role="alert" className="kp-problem">{err}</p>,
    input: <input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void take(e.target.files?.[0])} />,
  };
}

/** Export, import and delete-all, with how much this browser holds. */
export function DataPanel({ onMessage }: { onMessage: (m: string) => void }) {
  const t = useT();
  const usage = useKeepQuery((s) => s.usage(), []);
  const backup = useBackup(onMessage);
  const [confirm, setConfirm] = useState(false);
  const shared = useMyShares().length;

  const [withPhotos, setWithPhotos] = useState(false);
  const exportAll = async () => {
    const data = await mutate((s) => s.exportAll({ photos: withPhotos }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `cardiosense-my-heart-${todayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const u = usage.state === "ready" ? usage.data : null;
  const what = u ? counted(t, u) : "", line = !u ? "" : what ? t("keep.data.usage", { what, size: formatBytes(u.bytes) }) : t("keep.data.usageNone");

  return (
    <>
    <SharedLinks />
    <section aria-labelledby="keep-data-h" className="kp-part">
      <h2 id="keep-data-h" className="display-m">{t("keep.data.title")}</h2>
      <p className="kp-part-say" data-testid="usage">{line}{shared > 0 && " What you’ve shared also sits, encrypted, on our server until its link ends."}</p>
      <ul className="kp-acts">
        <li>
          <button type="button" className="kp-act" onClick={() => void exportAll()} disabled={!what}>{t("keep.data.export")}</button>
          <p>{t("keep.data.exportHint")}</p>
          {u && u.photos > 0 && (
            <label className="kp-photo-opt">
              <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
              <span>Include the {u.photos === 1 ? "kept picture" : `${u.photos} kept pictures`} of printouts. They make the file larger, and a picture can show a name printed on the page, so they are left out unless you tick this.</span>
            </label>
          )}
        </li>
        <li>
          <button type="button" className="kp-act" onClick={backup.open}>{t("keep.data.import")}</button>
          <p>{t("keep.data.importHint")}</p>
          {backup.input}
          {backup.problem}
        </li>
        <li>
          <button type="button" className="kp-act" onClick={() => setConfirm(true)}>{t("keep.data.deleteAll")}</button>
          <p>{t("keep.data.deleteAllHint")}</p>
        </li>
      </ul>
      {confirm && (
        <Dialog title={t("keep.data.deleteAllTitle")} onClose={() => setConfirm(false)}>
          <p>{t("keep.data.deleteAllBody")}</p>
          {shared > 0 && <p>The {shared === 1 ? "link" : `${shared} links`} you&rsquo;ve shared will stop working too.</p>}
          <div className="kp-dialog-acts">
            <button type="button" className="btn-secondary" data-autofocus onClick={() => setConfirm(false)}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              const open = await stopLinks();
              await mutate((s) => s.deleteAll());
              setConfirm(false);
              onMessage(open ? `${t("keep.data.deletedAll")} ${stillOpen(open)}` : t("keep.data.deletedAll"));
            }}>{t("keep.data.deleteAll")}</button>
          </div>
        </Dialog>
      )}
    </section>
    </>
  );
}
