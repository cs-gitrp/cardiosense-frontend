import type { Metadata } from "next";
import Bench from "./Bench";

export const metadata: Metadata = { title: "An experiment | My heart | CardioSense" };

export default function BenchPage({ params }: { params: { id: string } }) {
  return <Bench id={decodeURIComponent(params.id)} />;
}
