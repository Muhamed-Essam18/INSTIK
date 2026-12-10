import Link from "next/link";
import { LEGAL_KINDS, LEGAL_NAV_LABELS, LEGAL_SLUGS } from "@/lib/legal/placeholders";
import { legalPath } from "@/lib/routes";

/** The four legal links for every footer (spec 017). Real links, 44px tall, in the footer's own colour. */
export function LegalLinks({ linkClass }: { linkClass: string }) {
  return (
    <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-1">
      {LEGAL_KINDS.map((kind) => (
        <Link key={kind} href={legalPath(LEGAL_SLUGS[kind])} className={linkClass}>
          {LEGAL_NAV_LABELS[kind]}
        </Link>
      ))}
    </nav>
  );
}
