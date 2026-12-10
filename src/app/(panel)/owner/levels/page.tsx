import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerLevelsScreen } from "@/components/screens/OwnerLevelsScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Stages · Instik owner", robots: { index: false } };

/** Reads the session and the database, so it renders behind Suspense. */
export default function OwnerLevelsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <OwnerLevelsScreen />
    </Suspense>
  );
}
