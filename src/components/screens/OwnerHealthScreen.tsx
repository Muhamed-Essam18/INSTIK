import { HealthTable } from "@/components/owner/HealthTable";
import { healthService } from "@/lib/health/instance";
import { ownerHealthPath } from "@/lib/routes";
import { requireOwner } from "@/lib/session";

/** The owner's Health page: whether each service is set up, and when each last received an event. Owner only; no secrets. Renders behind Suspense. */
export async function OwnerHealthScreen() {
  const actor = await requireOwner(ownerHealthPath());
  const view = await healthService().health(actor);
  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-2">
        <h1 className="m-0 font-display text-title text-ink">Health</h1>
        <p className="m-0 text-body-lg text-slate">Is everything set up for launch? This page shows what is configured and when each service last got an event.</p>
      </div>
      <HealthTable view={view} />
    </div>
  );
}
