import { auth } from "@/auth";
import { checkAndRecord, rateKey } from "@/lib/ratelimit";
import { getActor } from "@/lib/session";
import { privacyService } from "@/lib/privacy/instance";

// GET /api/privacy/export: the signed-in person's own data as a JSON download. Rate limited (5 an hour). Never cached, never indexed.
// The person comes from the session, never from the request.

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(request: Request) {
  const session = await auth();
  const actor = session?.user ? await getActor() : null;
  if (!actor) return new Response(null, { status: 401, headers });

  const limit = await checkAndRecord("export", rateKey("user", actor.id));
  if (!limit.ok) return new Response(null, { status: 429, headers: { ...headers, "Retry-After": String(limit.retryAfterSeconds) } });

  // An owner may export any account (?user=<id>); for anyone else the service refuses another person's data.
  const asked = new URL(request.url).searchParams.get("user");
  let data;
  try {
    data = await privacyService().exportData(actor, asked && actor.role === "owner" ? asked : actor.id);
  } catch {
    return new Response(null, { status: 403, headers });
  }
  if (!data) return new Response(null, { status: 404, headers });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    status: 200,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="instik-data-${day}.json"` },
  });
}
