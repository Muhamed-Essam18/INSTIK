import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerAccountsScreen } from "@/components/screens/OwnerAccountsScreen";
import { PageFallback } from "@/components/screens/PageFallback";

export const metadata: Metadata = { title: "Accounts · Instik owner", robots: { index: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: SearchParams }) {
  const q = (await searchParams).q;
  return <OwnerAccountsScreen query={typeof q === "string" ? q : ""} />;
}

/** Reads the session, the search and the database, so it renders behind Suspense. */
export default function OwnerAccountsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
