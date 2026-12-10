import Link from "next/link";
import { privacyService } from "@/lib/privacy/instance";
import { ownerAccountPath, ownerAccountsPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";

/** The owner's Accounts page: find any account by email or name, then open it. Owner only (constitution VI). Renders behind Suspense. */
export async function OwnerAccountsScreen({ query }: { query: string }) {
  const actor = await requireOwner(ownerAccountsPath(query));
  const rows = await privacyService().searchAccounts(actor, query);
  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Accounts</h1>
        <p className="m-0 text-body-lg text-slate">Find an account to download its data, pause a creator, or delete it.</p>
      </div>
      <form role="search" action={ownerAccountsPath()} className="flex flex-wrap items-end gap-space-3">
        <label className="flex flex-col gap-space-1 text-label text-ink">
          Email or name
          <input name="q" defaultValue={query} autoComplete="off" className="min-h-11 min-w-72 rounded-sm border border-slate bg-paper px-space-3 text-body font-normal text-ink focus-visible:outline-ink" />
        </label>
        <button type="submit" className="min-h-11 rounded-md bg-coral px-space-6 text-label font-bold text-ink focus-visible:outline-ink">
          Search
        </button>
      </form>
      {query.trim().length > 0 && query.trim().length < 2 ? <p className="m-0 text-label text-slate">Type at least two letters.</p> : null}
      {query.trim().length >= 2 ? (
        rows.length === 0 ? (
          <p className="m-0 text-body text-slate">No account matches that.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-space-2 p-0">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={ownerAccountPath(r.id)} className="flex min-h-11 flex-wrap items-center gap-space-3 rounded-md bg-paper px-space-4 py-space-2 text-ink no-underline hover:text-ink">
                  <span className="font-semibold">{r.name ?? r.email}</span>
                  <span className="text-slate">{r.name ? r.email : ""}</span>
                  <span className="rounded-pill bg-teal px-2.5 py-1 text-caption">{r.role === "CREATOR" ? "Creator" : "Learner"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
