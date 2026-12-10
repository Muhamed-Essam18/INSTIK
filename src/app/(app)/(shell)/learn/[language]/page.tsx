import type { Metadata } from "next";
import { Suspense } from "react";
import { LibraryScreen } from "@/components/screens/LibraryScreen";
import { PageFallback } from "@/components/screens/PageFallback";
import { languageName } from "@/lib/language-name";
import { getLanguageBySlug } from "@/lib/languages";
import { libraryPath } from "@/lib/routes";
import { pageMeta } from "@/lib/seo/meta";

type Params = Promise<{ language: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { language: slug } = await params;
  const language = getLanguageBySlug(slug);
  if (!language) return { title: "Library · Instik" };
  const name = languageName(language);
  return pageMeta({
    title: `${name} video library · Instik`,
    description: `Real native speakers at your level, by stage. Browse the ${name} library and see every honest hour add up.`,
    path: libraryPath(slug),
  });
}

export default function LibraryPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <LibraryScreen params={params} />
    </Suspense>
  );
}
