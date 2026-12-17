/** The CardioSense mark: a heart drawn by the pulse line. The trace enters from the left as a flat baseline, beats
 * once (P, QRS, T) and becomes the heart's outline. `live` draws it in once on load (still under reduced motion). */
export function Mark({ size = 28, live = false, className = "" }: { size?: number; live?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={`shrink-0 ${className}`}>
      <path
        d="M16 27.5C9 22.4 4.2 18 4.2 12.2 4.2 8.6 7 6 10.3 6c2.4 0 4.4 1.3 5.7 3.3C17.3 7.3 19.3 6 21.7 6 25 6 27.8 8.6 27.8 12.2c0 5.8-4.8 10.2-11.8 15.3Z"
        fill="var(--heart-soft)"
        stroke="var(--heart)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M2 16.5h7.2l1.4-2 1.4 2h1.2l1.6-7.5 2.3 13 1.7-5.5h2.4l1.6-2.3 1.6 2.3H30"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
        style={live ? { strokeDasharray: 100, animation: "draw-in 1.1s var(--ease-out) both", ["--len" as string]: 100 } : undefined}
      />
    </svg>
  );
}
