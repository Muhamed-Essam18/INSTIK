import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerVideoOrderScreen } from "@/components/screens/OwnerVideoOrderScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Video order · Instik owner", robots: { index: false } };

/** Reads the session and the database, so it renders behind Suspense. */
export default function OwnerVideoOrderPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <OwnerVideoOrderScreen />
    </Suspense>
  );
}
