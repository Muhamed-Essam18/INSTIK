import { LegalEditor } from "@/components/owner/LegalEditor";
import { getLegalForEditing } from "@/lib/legal/instance";
import { LEGAL_KINDS } from "@/lib/legal/placeholders";
import { ownerLegalPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";

/** The owner's Legal pages editor: paste lawyer-approved wording for the four pages. Owner only (constitution VI). Renders behind Suspense. */
export async function OwnerLegalScreen() {
  const actor = await requireOwner(ownerLegalPath());
  const pages = await Promise.all(LEGAL_KINDS.map((kind) => getLegalForEditing(actor, kind)));
  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Legal pages</h1>
        <p className="m-0 text-body-lg text-slate">Privacy, Terms, Refunds and Imprint. Until a page is marked approved it shows a clear Draft notice to visitors.</p>
      </div>
      {pages.map((p) => (
        <LegalEditor
          key={p.kind}
          kind={p.kind}
          title={p.title}
          initialBody={p.body}
          initialApproved={p.approved}
          lastEdit={p.updatedAt ? `Last saved ${p.updatedAt.toISOString().slice(0, 10)}` : null}
        />
      ))}
    </div>
  );
}
