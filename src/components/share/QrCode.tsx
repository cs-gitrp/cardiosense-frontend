import { useMemo } from "react";
import { qrPath } from "@/lib/share/qr";

/** A QR code as one crisp vector. Always dark on white, in either theme: many cameras can't read the reverse. */
export function QrCode({ text, label, className, style }: { text: string; label: string; className?: string; style?: React.CSSProperties }) {
  const { path, size } = useMemo(() => qrPath(text), [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={className} style={style} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
