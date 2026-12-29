import type { Metadata } from "next";
import { Suspense } from "react";
import Experiments from "./Experiments";

export const metadata: Metadata = {
  title: "Experiments | My heart | CardioSense",
  description: "Coffee or no coffee, a walk or a rest: record a few each way, and see whether your heart noticed and how sure that is. Kept in your own browser.",
};

export default function ExperimentsPage() {
  return <Suspense fallback={null}><Experiments /></Suspense>;
}
