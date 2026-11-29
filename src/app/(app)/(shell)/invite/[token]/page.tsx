import type { Metadata } from "next";
import { Suspense } from "react";
import { PageFallback } from "@/components/screens/PageFallback";
import { InviteScreen } from "@/components/screens/InviteScreen";

export const metadata: Metadata = { title: "Invitation · Instik", robots: { index: false } };

// The page padding, main landmark and footer come from the (shell) layout.
export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <InviteScreen params={params} />
    </Suspense>
  );
}
