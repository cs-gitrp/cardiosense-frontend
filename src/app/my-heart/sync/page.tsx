import type { Metadata } from "next";
import { Suspense } from "react";
import Sync from "./Sync";

export const metadata: Metadata = { title: "Keep in sync | My heart | CardioSense" };

export default function SyncPage() {
  return (
    <Suspense fallback={null}>
      <Sync />
    </Suspense>
  );
}
