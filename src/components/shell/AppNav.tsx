import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { defaultLanguage } from "@/lib/languages";
import { landingPath } from "@/lib/routes";
import { GoalSlot } from "./GoalSlot";
import { HoursCardSlot, HoursPillFallback, HoursPillSlot } from "./HoursPillSlot";
import { NavLinks, NavLinksFallback } from "./NavLinks";
import { UserSlot } from "./UserSlot";

const wordmark =
  "flex min-h-11 items-center font-display font-extrabold text-ink no-underline hover:text-ink";

/**
 * The one navigation. A fixed sidebar from `lg` (1024px) up; below it a slim top bar and a bottom tab bar.
 * Both arrangements render the same NavLinks list, and the one that does not apply is `display: none`,
 * so it is neither seen nor reachable by keyboard. The page goes in `children`, between the two phone bars.
 */
export function AppNav({ children }: { children: ReactNode }) {
  const slug = defaultLanguage.slug;
  return (
    <div className="flex min-h-screen w-full flex-col lg:flex-row">
      {/* Wide screens: the sidebar. */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-space-4 overflow-y-auto border-r border-hairline bg-paper px-space-4 py-space-6 lg:flex">
        <Link href={landingPath()} className={`${wordmark} px-3.5 text-[28px] leading-8`}>
          instik
        </Link>
        <Suspense fallback={<NavLinksFallback variant="sidebar" defaultSlug={slug} />}>
          <NavLinks variant="sidebar" defaultSlug={slug} />
        </Suspense>
        <div className="grow" />
        <Suspense fallback={null}>
          <HoursCardSlot defaultSlug={slug} />
        </Suspense>
        <Suspense fallback={<span className="block min-h-11" aria-hidden="true" />}>
          <UserSlot variant="sidebar" />
        </Suspense>
      </aside>

      <div className="flex min-w-0 grow flex-col">
        {/* Phones: the slim top bar, then the place for the daily goal. */}
        <header className="sticky top-0 z-40 lg:hidden">
          <div className="flex items-center gap-space-3 border-b border-hairline bg-paper px-space-4 py-2.5">
            <Link href={landingPath()} className={`${wordmark} text-2xl`}>
              instik
            </Link>
            <div className="grow" />
            <Suspense fallback={<HoursPillFallback defaultSlug={slug} />}>
              <HoursPillSlot defaultSlug={slug} />
            </Suspense>
            <Suspense fallback={<span className="size-11" aria-hidden="true" />}>
              <UserSlot variant="bar" />
            </Suspense>
          </div>
          <Suspense fallback={null}>
            <GoalSlot defaultSlug={slug} variant="strip" />
          </Suspense>
        </header>

        <div className="flex grow flex-col pb-24 lg:pb-0">{children}</div>

        {/* Phones: the tab bar, after the page in the DOM so the page content comes first. */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-paper px-1.5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
          <Suspense fallback={<NavLinksFallback variant="tabs" defaultSlug={slug} />}>
            <NavLinks variant="tabs" defaultSlug={slug} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
