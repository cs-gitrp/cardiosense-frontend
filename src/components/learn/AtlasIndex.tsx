"use client";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { FINDINGS, type Finding } from "@/lib/cardiosense/findings";
import { GROUPS, type Group } from "@/lib/cardiosense/findings/library";
import { count, firstSentence, nameFor, prevalenceFor, share } from "@/lib/cardiosense/findings/atlas";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Everything a search can match: the name, the code, both plain texts and the group's names. */
function haystack(f: Finding): string {
  const g = GROUPS[f.group];
  return fold([nameFor(f.code), f.code, f.me.en, f.me.hinglish, g.en, g.hinglish].join(" "));
}

export function matches(f: Finding, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = haystack(f);
  return words.every((w) => h.includes(w));
}

function Card({ f }: { f: Finding }) {
  const lens = useLens();
  const lang = useLang();
  const t = useT();
  const p = prevalenceFor(f.code);
  return (
    <li>
      <Link
        href={learnHref(f.code)}
        className="group flex h-full flex-col rounded-[14px] border border-line bg-surface px-4 py-3.5 transition-colors hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--heart)]"
      >
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium text-ink group-hover:text-heart">{nameFor(f.code)}</span>
          {lens === "clinician" && <span className="font-mono text-[11px] text-ink-3">{f.code}</span>}
        </span>
        <span className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{firstSentence(f.me[lang])}</span>
        {lens !== "me" && p && (
          <span className="mt-2 font-mono text-[11px] text-ink-3">
            {t("learn.index.records", { n: count(p.records) })}
            {lens === "clinician" && <> · {share(p.share)}</>}
          </span>
        )}
      </Link>
    </li>
  );
}

/** The atlas index: every finding by section, searchable in English and Hinglish. */
export function AtlasIndex() {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState("");
  const searchId = useId();
  const shown = useMemo(() => FINDINGS.filter((f) => matches(f, q)), [q]);
  const groups = (Object.keys(GROUPS) as Group[])
    .map((g) => ({ g, items: shown.filter((f) => f.group === g) }))
    .filter((x) => x.items.length);

  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="display-l text-ink">{t("learn.index.title")}</h1>
        <p className="mt-3 text-ink-2">{t("learn.index.intro", { n: FINDINGS.length })}</p>
        <p className="mt-2 text-sm"><Link href="/learn/playground" title={t("play.learnLinkBody")} className="font-medium text-heart underline decoration-[color:var(--heart-line)] underline-offset-2 hover:text-heart-hover">{t("play.learnLink")}</Link></p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={searchId} className="sr-only">{t("learn.index.searchLabel")}</label>
        <div className="relative w-full max-w-md">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            id={searchId}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("learn.index.searchPlaceholder")}
            className="field w-full pl-9 pr-9"
            autoComplete="off"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label={t("learn.index.clear")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-3 hover:text-ink">
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
        <p className="text-sm text-ink-3" role="status" aria-live="polite">
          {t("learn.index.results", { n: shown.length, total: FINDINGS.length })}
        </p>
      </div>

      {groups.length === 0 && (
        <div className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
          <p>{t("learn.index.noMatch", { q })}</p>
          <button type="button" className="btn-secondary mt-3" onClick={() => setQ("")}>{t("learn.index.clear")}</button>
        </div>
      )}

      {groups.map(({ g, items }) => (
        <section key={g} aria-labelledby={`grp-${g}`} className="space-y-3">
          <div>
            <h2 id={`grp-${g}`} className="font-display text-lg font-semibold text-ink">
              {GROUPS[g][lang]} <span className="font-mono text-sm font-normal text-ink-3">{items.length}</span>
            </h2>
            <p className="text-sm text-ink-2">{t(`learn.groupBlurb.${g}`)}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => <Card key={f.code} f={f} />)}
          </ul>
        </section>
      ))}

      <HabitsTeaser />
    </div>
  );
}

export function HabitsTeaser() {
  const t = useT();
  return (
    <aside className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
      <div className="max-w-2xl">
        <h2 className="font-display text-base font-semibold text-ink">{t("learn.index.habitsTitle")}</h2>
        <p className="mt-0.5 text-sm text-ink-2">{t("learn.index.habitsBody")}</p>
      </div>
      <Link href="/learn/habits" className="btn-secondary">
        {t("learn.index.habitsLink")} <ArrowRight size={15} aria-hidden />
      </Link>
    </aside>
  );
}
