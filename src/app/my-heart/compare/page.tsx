import type { Metadata } from "next";
import { Suspense } from "react";
import ComparePage from "./ComparePage";

export const metadata: Metadata = { title: "Compare readings | My heart | CardioSense" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ComparePage />
    </Suspense>
  );
}
