/** How long between two days, in the words the strip uses: "same day", "3 weeks", "1 year 4 months". */
import type { useT } from "@/lib/i18n/useT";

type Translate = ReturnType<typeof useT>;

export const DAY = 86_400_000;

export function gapText(t: Translate, ms: number): string {
  const d = Math.round(Math.abs(ms) / DAY);
  if (d === 0) return t("keep.strip.sameDay");
  if (d === 1) return t("keep.strip.day");
  if (d < 14) return t("keep.strip.days", { n: d });
  if (d < 60) return t("keep.strip.weeks", { n: Math.round(d / 7) });
  const all = Math.round(d / 30.44), y = Math.floor(all / 12), m = all % 12;
  const years = y === 0 ? "" : y === 1 ? t("keep.strip.year") : t("keep.strip.years", { n: y });
  const months = m === 0 ? "" : m === 1 ? t("keep.strip.month") : t("keep.strip.months", { n: m });
  return [years, months].filter(Boolean).join(" ");
}
