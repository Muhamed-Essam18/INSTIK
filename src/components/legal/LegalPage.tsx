import Link from "next/link";
import { CookieList } from "./CookieList";
import { LegalBody } from "./LegalBody";
import { Wrap } from "@/components/marketing/Wrap";
import { LEGAL_KINDS, LEGAL_NAV_LABELS, LEGAL_SLUGS, PLACEHOLDER_NOTICE, type LegalKind } from "@/lib/legal/placeholders";
import { legalPath } from "@/lib/routes";
import type { LegalPageView } from "@/lib/legal/service";

const day = (d: Date) => d.toISOString().slice(0, 10);

/** One legal page (docs/design/Legal.dc.html): the four-page switcher, the Draft notice while not approved, the text, and the cookie list on Privacy. */
export function LegalPage({ view }: { view: LegalPageView }) {
  return (
    <Wrap max="max-w-[820px]" className="flex flex-col gap-7 pt-6 pb-20">
      <nav aria-label="Legal pages" className="flex flex-wrap gap-2">
        {LEGAL_KINDS.map((kind: LegalKind) => (
          <Link
            key={kind}
            href={legalPath(LEGAL_SLUGS[kind])}
            aria-current={kind === view.kind ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-pill px-4 text-[15px] font-semibold no-underline ${kind === view.kind ? "bg-ink text-cream" : "bg-paper text-ink hover:text-ink"}`}
          >
            {LEGAL_NAV_LABELS[kind]}
          </Link>
        ))}
      </nav>
      {view.draft ? (
        <p role="note" className="m-0 rounded-lg border border-hairline bg-sun/40 px-5 py-4 text-[15px] leading-[22px]">
          <strong>Draft.</strong> {PLACEHOLDER_NOTICE.replace(/^Draft\.\s*/, "")}
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 font-display text-[36px] leading-[42px] font-extrabold md:text-[44px] md:leading-[50px]">{view.title}</h1>
        <p className="m-0 text-[14px] text-slate">{view.updatedAt && !view.draft ? `Last updated ${day(view.updatedAt)}` : "Last updated [DATE]"}</p>
      </div>
      <LegalBody source={view.body} />
      {view.kind === "PRIVACY" ? <CookieList /> : null}
    </Wrap>
  );
}
