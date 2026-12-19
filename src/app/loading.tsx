import "@/components/system/system.css";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="cs-loading">
      <svg viewBox="0 0 1000 50" preserveAspectRatio="none" aria-hidden>
        <path d="M0 30H300C315 30 318 22 330 22C342 22 345 30 360 30H385L392 36L406 2L420 48L428 30H455C478 30 486 14 506 14C526 14 532 30 552 30H1000" pathLength={100} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
