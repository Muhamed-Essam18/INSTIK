import { safeLog } from "@/lib/log";

// POST /api/csp-report: where browsers send Content-Security-Policy reports (spec 017). It only writes one safe log line (the blocked
// directive and the blocked host, never a full address, query, page or any body text) and always answers 204. Bodies are capped.

const MAX_BYTES = 10_000;
const no = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  try {
    const text = (await request.text()).slice(0, MAX_BYTES);
    const json = JSON.parse(text) as Record<string, unknown>;
    const report = (json["csp-report"] ?? json) as Record<string, unknown>;
    const directive = String(report["effective-directive"] ?? report["violated-directive"] ?? "unknown").split(" ")[0];
    let host = "unknown";
    try {
      const blocked = String(report["blocked-uri"] ?? report["blockedURL"] ?? "");
      host = blocked.startsWith("http") ? new URL(blocked).host : blocked.split(/[:/]/)[0] || "unknown";
    } catch {
      // keep "unknown"
    }
    safeLog("csp-violation", { kind: directive, provider: host });
  } catch {
    // Not a report we can read: nothing to log.
  }
  return no();
}
