import type { Metadata } from "next";
import { Suspense } from "react";
import MyHeart from "./MyHeart";

export const metadata: Metadata = {
  title: "My heart | CardioSense",
  description: "Your saved ECG readings and your family's, on a timeline, kept in your own browser.",
};

export default function MyHeartPage() {
  return (
    <Suspense fallback={null}>
      <MyHeart />
    </Suspense>
  );
}
