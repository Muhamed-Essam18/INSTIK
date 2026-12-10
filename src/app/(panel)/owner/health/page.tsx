import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerHealthScreen } from "@/components/screens/OwnerHealthScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Health · Instik owner", robots: { index: false } };

/** Reads the session, the environment flags and the database, so it renders behind Suspense. */
export default function OwnerHealthPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <OwnerHealthScreen />
    </Suspense>
  );
}
