import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/screens/PageFallback";
import { OwnerThumbnailsScreen } from "@/components/screens/OwnerThumbnailsScreen";

export const metadata: Metadata = { title: "Thumbnails · Instik", robots: { index: false } };

export default function OwnerThumbnailsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <OwnerThumbnailsScreen />
    </Suspense>
  );
}
