import type { Metadata } from "next";
import { Suspense } from "react";
import Diary from "./Diary";

export const metadata: Metadata = {
  title: "Watch diary | My heart | CardioSense",
  description: "Watch ECGs on a calendar, each Inconclusive with its reason, next to the clinic 12-lead. Kept in your own browser.",
};

export default function WatchDiaryPage() {
  return (
    <Suspense fallback={null}>
      <Diary />
    </Suspense>
  );
}
