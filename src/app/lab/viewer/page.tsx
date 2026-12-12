import type { Metadata } from "next";
import ViewerDemo from "./ViewerDemo";

export const metadata: Metadata = {
  title: "ECG viewer (lab) | CardioSense",
  description: "A clinical 12-lead ECG viewer on true paper geometry, shown with a synthetic sample.",
  robots: { index: false, follow: false },
};

export default function ViewerLabPage() {
  return <ViewerDemo />;
}
