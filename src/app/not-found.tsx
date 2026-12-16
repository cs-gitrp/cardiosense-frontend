import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col justify-center py-10">
      <p className="font-mono text-sm text-text-subtle">404</p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-text">There&apos;s no page here</h1>
      <p className="mt-3 text-text-muted">The link may be from the old version of the site, or mistyped.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/read" className="btn-primary">Read an ECG</Link>
        <Link href="/" className="btn-secondary">Home</Link>
      </div>
    </div>
  );
}
