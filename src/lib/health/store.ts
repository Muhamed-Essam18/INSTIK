import "server-only";
import { db } from "@/lib/db";

// What the health page reads and what the webhooks and the mailer write (spec 017). No payloads, no addresses, no secrets.

export type Provider = "STRIPE" | "MUX";

/** Records that a signed webhook arrived. Best effort: a failure here never changes the webhook's answer. */
export async function recordWebhookSeen(provider: Provider, kind: string | undefined): Promise<void> {
  try {
    const lastKind = kind ? kind.slice(0, 80) : null;
    const lastAt = new Date();
    await db().webhookSeen.upsert({ where: { provider }, create: { provider, lastAt, lastKind }, update: { lastAt, lastKind } });
  } catch {
    // The webhook itself matters more than this note.
  }
}

/** Records one sent (or failed) sign-in or billing email: the kind and whether it went, never the address. */
export async function recordEmailSent(kind: string, ok: boolean): Promise<void> {
  try {
    await db().emailLog.create({ data: { kind: kind.slice(0, 40), ok } });
  } catch {
    // Same: never break the email.
  }
}

export async function lastWebhookSeen(): Promise<Record<Provider, { at: Date; kind: string | null } | null>> {
  const rows = await db().webhookSeen.findMany();
  const find = (p: Provider) => {
    const row = rows.find((r) => r.provider === p);
    return row ? { at: row.lastAt, kind: row.lastKind } : null;
  };
  return { STRIPE: find("STRIPE"), MUX: find("MUX") };
}

export async function lastEmailSent(): Promise<{ at: Date; ok: boolean } | null> {
  const row = await db().emailLog.findFirst({ orderBy: { sentAt: "desc" }, select: { sentAt: true, ok: true } });
  return row ? { at: row.sentAt, ok: row.ok } : null;
}

export async function pingDatabase(): Promise<boolean> {
  try {
    await db().$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
