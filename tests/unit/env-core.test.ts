import { describe, expect, it } from "vitest";
import { isStrictEnv, validateEnv } from "@/lib/env-core";

const base = {
  DATABASE_URL: "postgresql://u:secret@h/db", DIRECT_URL: "postgres://u:secret@h/db", AUTH_SECRET: "x".repeat(32),
  AUTH_GOOGLE_ID: "g", AUTH_GOOGLE_SECRET: "gs", AUTH_RESEND_KEY: "re_1", EMAIL_FROM: "Instik <hello@instik.online>", IP_HASH_SALT: "s".repeat(16),
};
const prod = {
  ...base, AUTH_URL: "https://instik.online", SITE_URL: "https://instik.online", STRIPE_SECRET_KEY: "sk_live_abc", STRIPE_WEBHOOK_SECRET: "whsec_1",
  BILLING_LIVE: "true", MUX_SIGNING_KEY_ID: "k", MUX_SIGNING_PRIVATE_KEY: "p", MUX_TOKEN_ID: "t", MUX_TOKEN_SECRET: "ts", MUX_WEBHOOK_SECRET: "w",
  BLOB_READ_WRITE_TOKEN: "b", OWNER_EMAILS: "boss@instik.online",
};
const names = (r: ReturnType<typeof validateEnv>) => (r.ok ? [] : r.problems.map((p) => p.name));

describe("validateEnv", () => {
  it("strict only when VERCEL_ENV is production", () => {
    expect(isStrictEnv({ VERCEL_ENV: "production" })).toBe(true);
    expect(isStrictEnv({ VERCEL_ENV: "preview" })).toBe(false);
    expect(isStrictEnv({})).toBe(false);
  });
  it("accepts a full production environment", () => {
    expect(validateEnv(prod, { strict: true }).ok).toBe(true);
  });
  it("accepts test keys and a thin environment outside production", () => {
    expect(validateEnv({ ...base, STRIPE_SECRET_KEY: "sk_test_1" }, { strict: false }).ok).toBe(true);
    expect(validateEnv(base, { strict: false }).ok).toBe(true);
  });
  it("refuses a test key in production", () => {
    expect(names(validateEnv({ ...prod, STRIPE_SECRET_KEY: "sk_test_1" }, { strict: true }))).toContain("STRIPE_SECRET_KEY");
  });
  it("requires BILLING_LIVE=true in production", () => {
    const { BILLING_LIVE: _b, ...rest } = prod;
    void _b;
    const n = names(validateEnv(rest, { strict: true }));
    expect(n).toContain("BILLING_LIVE");
    expect(n).toContain("STRIPE_SECRET_KEY");
  });
  it("refuses BILLING_LIVE=true with a test key in any mode", () => {
    expect(names(validateEnv({ ...base, STRIPE_SECRET_KEY: "sk_test_1", BILLING_LIVE: "true" }, { strict: false }))).toContain("BILLING_LIVE");
  });
  it("refuses a live key without BILLING_LIVE in any mode", () => {
    expect(names(validateEnv({ ...base, STRIPE_SECRET_KEY: "rk_live_1" }, { strict: false }))).toContain("STRIPE_SECRET_KEY");
  });
  it("checks addresses, sender and owners in production", () => {
    const n = names(validateEnv({ ...prod, AUTH_URL: "http://instik.online", SITE_URL: "https://example.com", EMAIL_FROM: "a@gmail.com", OWNER_EMAILS: "nope" }, { strict: true }));
    expect(n).toEqual(expect.arrayContaining(["AUTH_URL", "SITE_URL", "EMAIL_FROM", "OWNER_EMAILS"]));
  });
  it("requires the Mux and Blob settings in production", () => {
    const { MUX_TOKEN_ID: _m, BLOB_READ_WRITE_TOKEN: _b, ...rest } = prod;
    void _m; void _b;
    expect(names(validateEnv(rest, { strict: true }))).toEqual(expect.arrayContaining(["MUX_TOKEN_ID", "BLOB_READ_WRITE_TOKEN"]));
  });
  it("never puts a value in a problem", () => {
    const r = validateEnv({ ...prod, STRIPE_SECRET_KEY: "sk_test_SUPERSECRET", AUTH_SECRET: "short-secret-value" }, { strict: true });
    expect(JSON.stringify(r)).not.toMatch(/SUPERSECRET|short-secret-value/);
  });
});
