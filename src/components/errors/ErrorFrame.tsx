import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { landingPath } from "@/lib/routes";

/**
 * A small page frame for the error page: the brand name and the legal links, nothing that reads the session or the database, so it
 * still renders when the rest of the app is broken. (The not-found page uses the normal app frame.)
 */
export function ErrorFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <header className="mx-auto flex w-full max-w-[1240px] items-center px-8 py-5">
        <Link href={landingPath()} className="font-display text-[30px] leading-[34px] font-extrabold text-ink no-underline hover:text-ink">
          instik
        </Link>
      </header>
      {children}
      <footer className="border-t border-hairline">
        <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-4 px-8 py-8 text-[14px]">
          <span className="font-display text-[22px] font-extrabold">instik</span>
          <LegalLinks linkClass="inline-flex min-h-11 items-center text-ink" />
        </div>
      </footer>
    </div>
  );
}
