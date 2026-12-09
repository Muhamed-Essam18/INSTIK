import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerEarningsScreen } from "@/components/screens/OwnerEarningsScreen";
import { PageFallback } from "@/components/screens/PageFallback";

// A Stripe refresh of a busy month can take a while; this applies to every Server Action used on the page.
export const maxDuration = 60;

export const metadata: Metadata = { title: "Earnings · Instik owner", robots: { index: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Earnings({ searchParams }: { searchParams: SearchParams }) {
  const { month, lines } = await searchParams;
  const linesPage = typeof lines === "string" && /^\d{1,4}$/.test(lines) ? Number(lines) : 1;
  return <OwnerEarningsScreen month={typeof month === "string" ? month : undefined} linesPage={linesPage} />;
}

/** Reads the session, the database and the query string, so it renders behind Suspense. A bad month falls back to the current one. */
export default function OwnerEarningsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Earnings searchParams={searchParams} />
    </Suspense>
  );
}
