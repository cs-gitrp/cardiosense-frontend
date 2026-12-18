import type { Metadata } from "next";
import { Suspense } from "react";
import WatchCompare from "./WatchCompare";

export const metadata: Metadata = { title: "Watch strip and clinic 12-lead | My heart | CardioSense" };

export default function WatchComparePage() {
  return (
    <Suspense fallback={null}>
      <WatchCompare />
    </Suspense>
  );
}
