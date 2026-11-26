import type { Metadata } from "next";
import Link from "next/link";
import { AppFrame } from "@/components/shell/AppFrame";
import { Container } from "@/components/shell/Container";
import { landingPath } from "@/lib/routes";

export const metadata: Metadata = { title: "Page not found · Instik" };

export default function NotFound() {
  return (
    <AppFrame>
      <Container as="main" id="main" tabIndex={-1} className="grow py-space-12 focus:outline-none">
        <div className="flex flex-col gap-space-4">
          <h1 className="font-display text-title text-ink">We can&apos;t find that page</h1>
          <p className="text-body-lg text-ink">It may have moved, or it may never have been here.</p>
          <Link href={landingPath()} className="inline-flex min-h-11 items-center self-start text-label underline">
            Back to the start
          </Link>
        </div>
      </Container>
    </AppFrame>
  );
}
