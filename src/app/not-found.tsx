import type { Metadata } from "next";
import Link from "next/link";
import { ErrorCard, errorButtonClasses } from "@/components/errors/ErrorCard";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { AppFrame } from "@/components/shell/AppFrame";
import { defaultLanguage } from "@/lib/languages";
import { landingPath, libraryPath } from "@/lib/routes";

export const metadata: Metadata = { title: "Page not found · Instik", robots: { index: false } };

/** The friendly 404 (docs/design/NotFound.dc.html). Also what a video that is not live answers: no detail about it. */
export default function NotFound() {
  return (
    <AppFrame>
      <ErrorCard big="404" title="We couldn't find that page." body="The link may be old, or the video may have been taken down. Your hours are safe.">
        <Link href={landingPath()} className={errorButtonClasses.primary}>
          Go home
        </Link>
        <Link href={libraryPath(defaultLanguage.slug)} className={errorButtonClasses.secondary}>
          Browse the library
        </Link>
      </ErrorCard>
      <MarketingFooter />
    </AppFrame>
  );
}
