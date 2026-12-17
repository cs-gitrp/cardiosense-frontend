import type { Metadata } from "next";
import SavedReadingView from "./SavedReadingView";

export const metadata: Metadata = { title: "Saved reading | My heart | CardioSense" };

export default function SavedReadingPage({ params }: { params: { id: string } }) {
  return <SavedReadingView id={decodeURIComponent(params.id)} />;
}
