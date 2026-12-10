import type { HealthView } from "@/lib/health/service";

const badge: Record<string, string> = { ok: "bg-teal text-ink", warning: "bg-sun text-ink", missing: "bg-coral-tint text-ink" };
const word: Record<string, string> = { ok: "Set up", warning: "Check", missing: "Missing" };

const when = (d: Date | null) => (d ? d.toISOString().replace("T", " ").slice(0, 16) + " UTC" : "never");

/** The health page table: plain status words, the last event per service ("never" when there is none), no secrets. */
export function HealthTable({ view }: { view: HealthView }) {
  return (
    <div className="flex flex-col gap-space-4">
      <p role="status" className="m-0 text-body-lg text-ink">
        {view.summary}
      </p>
      <div className="overflow-x-auto rounded-lg border border-hairline bg-paper">
        <table className="w-full border-collapse text-left text-body">
          <caption className="sr-only">Service status</caption>
          <thead>
            <tr className="text-label text-slate">
              <th scope="col" className="px-space-4 py-space-3">Service</th>
              <th scope="col" className="px-space-4 py-space-3">Status</th>
              <th scope="col" className="px-space-4 py-space-3">Details</th>
              <th scope="col" className="px-space-4 py-space-3">Last event</th>
            </tr>
          </thead>
          <tbody>
            {view.items.map((item) => (
              <tr key={item.key} className="border-t border-hairline">
                <th scope="row" className="px-space-4 py-space-3 font-semibold text-ink">{item.label}</th>
                <td className="px-space-4 py-space-3">
                  <span className={`rounded-pill px-2.5 py-1 text-caption ${badge[item.status]}`}>{word[item.status]}</span>
                </td>
                <td className="px-space-4 py-space-3 text-ink">{item.detail}</td>
                <td className="px-space-4 py-space-3 text-slate">{item.lastEvent ? when(item.lastEvent) : item.key.endsWith("webhook") || item.key === "resend" ? "never" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 text-caption text-slate">
        Nothing secret is shown here. Setup steps are in <code>docs/launch.md</code>. Checked {when(view.checkedAt)}.
      </p>
    </div>
  );
}
