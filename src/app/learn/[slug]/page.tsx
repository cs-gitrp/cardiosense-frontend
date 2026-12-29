import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FindingView } from "@/components/learn/FindingView";
import { aboutFinding, findingFor } from "@/lib/cardiosense/findings";
import { firstSentence, nameFor } from "@/lib/cardiosense/findings/atlas";
import { ALL_SLUGS, codeForSlug } from "@/lib/cardiosense/findings/slug";

export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_SLUGS.map((slug) => ({ slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const code = codeForSlug(params.slug);
  if (!code) return { title: "Not found | CardioSense" };
  const f = findingFor(code);
  return {
    title: `${nameFor(code)} | Learn | CardioSense`,
    description: f ? firstSentence(aboutFinding(f, "en")) : "",
  };
}

export default function FindingPage({ params }: { params: { slug: string } }) {
  const code = codeForSlug(params.slug);
  if (!code) notFound();
  return <FindingView code={code} />;
}
