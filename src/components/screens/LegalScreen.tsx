import { LegalPage } from "@/components/legal/LegalPage";
import { readLegalPage } from "@/lib/legal/read";
import type { LegalKind } from "@/lib/legal/placeholders";

/** One public legal page. It reads the saved text, so the page renders it behind Suspense. */
export async function LegalScreen({ kind }: { kind: LegalKind }) {
  return <LegalPage view={await readLegalPage(kind)} />;
}
