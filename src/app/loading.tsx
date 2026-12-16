export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-[40vh] items-center justify-center">
      <svg width="120" height="40" viewBox="0 0 120 40" aria-hidden className="text-accent">
        <path d="M0 22h34l5-12 7 24 6-18 4 6h64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          strokeLinejoin="round" strokeDasharray="160" className="animate-[trace_1.4s_ease-in-out_infinite] motion-reduce:animate-none" />
      </svg>
    </div>
  );
}
