/** A score with its uncertainty, drawn to one scale so rows can be compared by eye. The numbers are always written beside it. */
export function Whisker({ v, lo, hi, min, max, mark, hollow, ends }: { v: number | null | undefined; lo?: number | null; hi?: number | null; min: number; max: number; /** a reference to compare with */ mark?: number; hollow?: boolean; ends?: boolean }) {
  if (v == null) return null;
  const at = (x: number) => `${Math.min(100, Math.max(0, ((x - min) / (max - min)) * 100))}%`;
  return (
    <span className="wh" aria-hidden data-min={ends ? min : undefined} data-max={ends ? max : undefined}>
      {mark != null && <s style={{ left: at(mark) }} />}
      {lo != null && hi != null && <i style={{ left: at(lo), right: `calc(100% - ${at(hi)})` }} />}
      <b data-hollow={hollow || undefined} style={{ left: at(v) }} />
    </span>
  );
}
