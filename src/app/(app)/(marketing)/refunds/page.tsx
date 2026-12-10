import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/screens/PageFallback";
import { LegalScreen } from "@/components/screens/LegalScreen";
import { LEGAL_DESCRIPTIONS, LEGAL_TITLES } from "@/lib/legal/placeholders";
import { pageMeta } from "@/lib/seo/meta";

export const metadata: Metadata = pageMeta({ title: `${LEGAL_TITLES.REFUNDS} · Instik`, description: LEGAL_DESCRIPTIONS.REFUNDS, path: "/refunds" });

export default function Page() {
  return (
    <Suspense fallback={<PageFallback />}>
      <LegalScreen kind="REFUNDS" />
    </Suspense>
  );
}
