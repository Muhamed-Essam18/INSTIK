import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerAccountScreen } from "@/components/screens/OwnerAccountScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Account · Instik owner", robots: { index: false } };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  return <OwnerAccountScreen id={(await params).id} />;
}

/** Reads the session and the database, so it renders behind Suspense. */
export default function OwnerAccountPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Content params={params} />
    </Suspense>
  );
}
