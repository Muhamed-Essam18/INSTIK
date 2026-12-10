import { notFound } from "next/navigation";
import { languageName } from "@/lib/language-name";
import { getLanguageBySlug, isAvailable } from "@/lib/languages";
import { ogCard, ogSize } from "@/lib/seo/og";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "Instik video library";

export default async function Image({ params }: { params: Promise<{ language: string }> }) {
  const language = getLanguageBySlug((await params).language);
  if (!language || !isAvailable(language)) notFound();
  return ogCard({ title: `${languageName(language)} video library`, subtitle: "Real people, at your level." });
}
