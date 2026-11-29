import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";

/** Marketing pages: full-width sections and the marketing footer. The navigation comes from the (app) layout. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <main id="main" tabIndex={-1} className="grow focus:outline-none">
        {children}
      </main>
      <MarketingFooter />
    </>
  );
}
