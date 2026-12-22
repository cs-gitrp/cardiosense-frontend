/** The CardioSense mark: one heartbeat's real electrical loop, seen inside a sphere (the same mark as the home page). */
export function Mark({ size = 28, className = "" }: { size?: number; live?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden className={`shrink-0 ${className}`} fill="none">
      <ellipse cx="15" cy="15" rx="13" ry="13" stroke="currentColor" strokeWidth="1.3" />
      <ellipse cx="15" cy="15" rx="13" ry="5" stroke="currentColor" strokeWidth="1.1" opacity=".55" />
      <path d="M8 18 C 10 6, 15 6, 16 14 C 17 22, 22 22, 23 10" stroke="var(--pen)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
