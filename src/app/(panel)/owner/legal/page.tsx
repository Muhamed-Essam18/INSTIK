import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerLegalScreen } from "@/components/screens/OwnerLegalScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Legal pages · Instik owner", robots: { index: false } };

/** Reads the session and the database, so it renders behind Suspense. */
export default function OwnerLegalPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <OwnerLegalScreen />
    </Suspense>
  );
}
