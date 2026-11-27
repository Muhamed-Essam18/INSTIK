import { Suspense, type ReactNode } from "react";
import { OwnerNav, OwnerNavFallback } from "@/components/owner/OwnerNav";
import { getActor } from "@/lib/session";
import { thumbnailService } from "@/lib/thumbnails/instance";

/** The nav with the count of thumbnails waiting. Only an owner is counted; every page behind the layout checks the role itself. */
async function OwnerNavWithCount() {
  const actor = await getActor();
  const waiting = actor?.role === "owner" ? ((await thumbnailService().listWaiting(actor))?.length ?? 0) : 0;
  return <OwnerNav thumbnailsWaiting={waiting} />;
}

/** The owner area: its navigation above the page. Every page behind it checks the owner role itself. */
export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<OwnerNavFallback />}>
        <OwnerNavWithCount />
      </Suspense>
      {children}
    </>
  );
}
