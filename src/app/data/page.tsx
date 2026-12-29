import type { Metadata } from "next";
import DataMap from "./DataMap";

export const metadata: Metadata = {
  title: "Data map | CardioSense",
  description: "Where CardioSense's models learned (PTB-XL, Germany) and where they were tested without retraining (US, China, Brazil), with the numbers, and how to read them.",
};

export default function DataPage() {
  return <DataMap />;
}
