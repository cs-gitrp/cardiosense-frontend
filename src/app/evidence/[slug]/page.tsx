import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { nameFor } from "@/lib/cardiosense/findings/atlas";
import { ALL_SLUGS, codeForSlug } from "@/lib/cardiosense/findings/slug";
import Gallery from "./Gallery";

export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_SLUGS.map((slug) => ({ slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const code = codeForSlug(params.slug);
  if (!code) return { title: "Not found | CardioSense" };
  return {
    title: `${nameFor(code)}: failure gallery | Evidence | CardioSense`,
    description: `Test ECGs where CardioSense misread ${nameFor(code)}, chosen by a rule written before the results, with the likely reason for each.`,
  };
}

export default function FailurePage({ params }: { params: { slug: string } }) {
  const code = codeForSlug(params.slug);
  if (!code) notFound();
  return <Gallery code={code} />;
}
