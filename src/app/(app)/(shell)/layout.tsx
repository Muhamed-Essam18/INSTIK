import type { ReactNode } from "react";
import { Container } from "@/components/shell/Container";
import { Footer } from "@/components/shell/Footer";
import { defaultLanguage } from "@/lib/languages";
import { hostsPath, pricingPath } from "@/lib/routes";

/** Learner pages: the page padding and the footer. The navigation comes from the (app) layout. */
export default function ShellLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Container as="main" id="main" tabIndex={-1} className="grow py-space-12 focus:outline-none">
        {children}
      </Container>
      <Footer hostsHref={hostsPath(defaultLanguage.slug)} pricingHref={pricingPath()} />
    </>
  );
}
