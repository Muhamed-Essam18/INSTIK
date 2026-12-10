import { describe, expect, it } from "vitest";
import { createHealthService, type HealthDeps } from "@/lib/health/service";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner } from "../../helpers/earnings-memory";

const SECRETS = {
  STRIPE_SECRET_KEY: "sk_live_SUPERSECRETKEY123",
  STRIPE_WEBHOOK_SECRET: "whsec_SECRETSECRET",
  MUX_SIGNING_KEY_ID: "kid_SECRET",
  MUX_SIGNING_PRIVATE_KEY: "PRIVATEKEYMATERIAL",
  MUX_TOKEN_ID: "tokid_SECRET",
  MUX_TOKEN_SECRET: "toksecret_SECRET",
  MUX_WEBHOOK_SECRET: "muxwh_SECRET",
  AUTH_RESEND_KEY: "re_SECRETKEY",
  EMAIL_FROM: "Instik <hello@instik.online>",
  BLOB_READ_WRITE_TOKEN: "blob_SECRET",
  DATABASE_URL: "postgres://user:hunter2@host/db",
  VERCEL_ENV: "production",
};

const seen = { at: new Date("2026-12-09T09:00:00Z"), kind: "invoice.paid" };
const deps = (over: Partial<HealthDeps> = {}): HealthDeps => ({
  env: SECRETS,
  pingDatabase: async () => true,
  lastWebhookSeen: async () => ({ STRIPE: seen, MUX: { at: seen.at, kind: "video.asset.ready" } }),
  lastEmailSent: async () => ({ at: seen.at, ok: true }),
  now: () => new Date("2026-12-09T10:00:00Z"),
  ...over,
});

describe("health", () => {
  it("refuses a creator, a learner and no one", async () => {
    const s = createHealthService(deps());
    await expect(s.health(creatorActor())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.health(learnerActor)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(s.health(null)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("says All set and shows Stripe live with last events", async () => {
    const v = await createHealthService(deps()).health(owner);
    expect(v.overall).toBe("ok");
    expect(v.summary).toBe("All set.");
    expect(v.items.find((i) => i.key === "stripe")?.detail).toBe("Live mode.");
    expect(v.items.find((i) => i.key === "stripe-webhook")?.lastEvent).toEqual(seen.at);
  });

  it("never contains a key, a secret, an address or a connection string", async () => {
    const json = JSON.stringify(await createHealthService(deps()).health(owner));
    for (const secret of ["SUPERSECRETKEY", "whsec_", "PRIVATEKEYMATERIAL", "toksecret", "re_SECRET", "blob_SECRET", "hunter2", "postgres://", "hello@instik.online", "sk_live"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("flags test mode on production, a missing webhook event and an unreachable database", async () => {
    const v = await createHealthService(
      deps({ env: { ...SECRETS, STRIPE_SECRET_KEY: "sk_test_x" }, pingDatabase: async () => false, lastWebhookSeen: async () => ({ STRIPE: null, MUX: null }) }),
    ).health(owner);
    expect(v.overall).toBe("attention");
    expect(v.items.find((i) => i.key === "stripe")?.status).toBe("warning");
    expect(v.items.find((i) => i.key === "database")?.status).toBe("warning");
    expect(v.items.find((i) => i.key === "stripe-webhook")?.lastEvent).toBeNull();
  });

  it("reports what is missing", async () => {
    const v = await createHealthService(deps({ env: { VERCEL_ENV: "production" } })).health(owner);
    expect(v.items.filter((i) => i.status === "missing").map((i) => i.key)).toEqual(["stripe", "stripe-webhook", "mux", "mux-webhook", "resend", "blob"]);
  });
});
