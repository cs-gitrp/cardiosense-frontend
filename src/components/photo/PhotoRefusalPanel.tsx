"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronDown, RotateCw, Wrench } from "lucide-react";
import { REFUSAL_TIPS, type PhotoLayout, type PhotoRefusal } from "@/lib/cardiosense/photo";
import { Now } from "@/components/reading/Now";
import { photoLeadsRead } from "@/lib/cardiosense/explain";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

const GRID: Record<PhotoLayout, [number, number]> = { "3x4": [3, 4], "6x2": [6, 2], "12x1": [12, 1], "6x1": [6, 1] };

/** A small picture of a printout layout: rows of short traces (and a rhythm strip for 3x4). */
export function LayoutPicture({ layout }: { layout: PhotoLayout }) {
  const [rows, cols] = GRID[layout];
  const strip = layout === "3x4";
  const H = 60, W = 84, total = rows + (strip ? 1 : 0), rh = H / total;
  const cw = W / cols;
  const wave = (x0: number, y: number, w: number) => {
    const s = w / 6;
    return `M${x0 + 2} ${y}h${s}l${s * 0.3} ${-rh * 0.3}l${s * 0.3} ${rh * 0.5}l${s * 0.3} ${-rh * 0.2}h${w - s * 1.9 - 4}`;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-12 w-auto" aria-hidden>
      <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="3" fill="var(--paper)" stroke="var(--line-strong)" />
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (
        <path key={`${r}-${c}`} d={wave(c * cw, (r + 0.6) * rh, cw)} fill="none" stroke="var(--ink-2)" strokeWidth="1" />
      )))}
      {strip && <path d={wave(0, (rows + 0.6) * rh, W)} fill="none" stroke="var(--ink-2)" strokeWidth="1" />}
    </svg>
  );
}

/**
 * "Why couldn't we read this photo?": the cause, tips for a better picture, what was traced (unreadable), and for a
 * layout the reader couldn't tell, the person's own pick, which reads the same photo again. When the reader found no lead
 * labels at all (`ecgFound` false) the picture may not be a printout: the words say so, a better photo leads, and the
 * layout choice waits behind "it is a printout". A picture refused for its size (reason "too_small") was never looked at:
 * it asks for the original photo and says nothing about leads.
 */
export function PhotoRefusalPanel({ r, onLayout, onAnother, onRetry, busy = false }: {
  r: PhotoRefusal; onLayout?: (l: PhotoLayout) => void; onAnother: () => void; onRetry?: () => void; busy?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const lens = useLens();
  const [pick, setPick] = useState<PhotoLayout | null>(null);
  const small = r.code === "unreadable" && r.reason === "too_small";
  const bare = !small && r.ecgFound === false && (r.code === "layout_unknown" || r.code === "unreadable");
  const [choosing, setChoosing] = useState(!bare);
  // opening the door removes the button that had focus: hand it to the first layout instead
  const opened = useRef(false), group = useRef<HTMLDivElement>(null);
  useEffect(() => { if (choosing && opened.current) group.current?.querySelector<HTMLElement>("[role=radio]")?.focus(); }, [choosing]);
  const base = `photo.why.${r.code}` as const;
  const cause = (small ? "photo.why.unreadable_small.cause" : bare ? `photo.why.${r.code}_bare.cause` : `${base}.cause`) as Key;
  // a layout_unknown without labels gets its own tips (a better photo first); a tiny picture needs the original;
  // unreadable otherwise keeps its retake tips
  const tips = small ? "photo.why.unreadable_small" : bare && r.code === "layout_unknown" ? "photo.why.layout_unknown_bare" : base;
  const n = small ? 2 : REFUSAL_TIPS[r.code];
  const read = r.code === "unreadable" && !small ? photoLeadsRead(r) : null;
  const retry = r.code === "digitiser_failed" || r.code === "digitiser_unavailable";
  return (
    <section role="alert" className="panel ph-sec" aria-labelledby="ph-why">
      <h2 id="ph-why" className="flex items-center gap-2 title-sub">
        <Wrench size={17} className="text-ink-2" aria-hidden /> {t("photo.why.title")}
      </h2>
      <div className="text-sm">
        <p className="text-ink">{t(cause)}</p>
        {(lang !== "en" || lens === "clinician") && r.said && <p className="mt-1 text-xs text-ink-3">{t("photo.why.said", { msg: r.said })}</p>}
        {read && <p className="mt-2 text-ink-2">{read.length ? t("photo.why.leadsRead", { leads: read.join(", ") }) : t("photo.why.leadsNone")}</p>}
        <Now />
      </div>
      {n > 0 && (
        <div>
          <p className="text-sm font-medium text-ink">{t("photo.why.tipsTitle")}</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm text-ink-2">
            {Array.from({ length: n }, (_, j) => <li key={j}>{t(`${tips}.t${j + 1}` as Key)}</li>)}
          </ul>
        </div>
      )}

      {r.code === "layout_unknown" && onLayout && !choosing && (
        <div className="border-t border-line pt-3">
          <button type="button" className="btn-ghost -ml-5" aria-expanded={false} onClick={() => { opened.current = true; setChoosing(true); }}>
            <ChevronDown size={15} aria-hidden /> {t("photo.why.layout.open")}
          </button>
        </div>
      )}
      {r.code === "layout_unknown" && onLayout && choosing && (
        <div className="space-y-3 border-t border-line pt-4">
          <div>
            <p id="ph-layout" className="text-sm font-medium text-ink">{t("photo.why.layout.title")}</p>
            <p className="text-xs text-ink-3">{t("photo.why.layout.hint")}</p>
          </div>
          <div ref={group} role="radiogroup" aria-labelledby="ph-layout" className="grid gap-2 sm:grid-cols-3">
            {r.layouts.map((l) => {
              const on = pick === l;
              return (
                <button key={l} type="button" role="radio" aria-checked={on} onClick={() => setPick(l)}
                  className={cn("flex items-center gap-3 rounded-sm border px-3 py-2 text-left transition-colors",
                    on ? "border-ink bg-surface-2" : "border-line hover:border-line-strong")}>
                  <LayoutPicture layout={l} />
                  <span className="min-w-0">
                    <span className="block font-mono text-sm font-semibold text-ink">{l}</span>
                    <span className="block text-xs text-ink-2">{t(`photo.why.layout.l${l}` as Key)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className={bare ? "btn-secondary" : "btn-primary"} disabled={!pick || busy} onClick={() => pick && onLayout(pick)}>
            {t("photo.why.layout.go")}
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {retry && onRetry && (
          <button type="button" className="btn-primary" onClick={onRetry} disabled={busy}><RotateCw size={15} aria-hidden /> {t("errors.tryAgain")}</button>
        )}
        <button type="button" className={(r.code === "layout_unknown" && !bare) || (retry && onRetry) ? "btn-secondary" : "btn-primary"} onClick={onAnother}>
          <Camera size={15} aria-hidden /> {t("photo.why.retake")}
        </button>
      </div>
    </section>
  );
}
