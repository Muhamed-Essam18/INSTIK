import { notFound } from "next/navigation";
import { AccountAdmin } from "@/components/owner/AccountAdmin";
import { env } from "@/lib/env";
import { privacyService } from "@/lib/privacy/instance";
import { ownerAccountPath } from "@/lib/routes";
import { parseOwnerEmails } from "@/lib/roles/rules";
import { requireOwner } from "@/lib/session";

const WARNING_TEXT = { "videos-in-review": "This creator has videos waiting for review. They will be taken off the site.", "unpaid-earnings": "This creator has earnings that are not marked as paid." } as const;

/** One account for the owner: download, pause or resume, delete. Owner only; anything else is a not-found page. */
export async function OwnerAccountScreen({ id }: { id: string }) {
  const actor = await requireOwner(ownerAccountPath(id));
  const service = privacyService();
  const [account, preview] = await Promise.all([service.getAccount(actor, id), service.previewDeletion(actor, id)]);
  if (!account) notFound();
  const isOwnerAccount = parseOwnerEmails(env().OWNER_EMAILS).includes(account.email.toLowerCase());
  return (
    <div className="flex flex-col gap-space-6">
      <h1 className="m-0 font-display text-title text-ink">Account</h1>
      <AccountAdmin
        id={account.id}
        email={account.email}
        name={account.name}
        role={account.role}
        paused={account.paused}
        warnings={(preview?.warnings ?? []).map((w) => WARNING_TEXT[w])}
        isOwnerAccount={isOwnerAccount}
      />
    </div>
  );
}
