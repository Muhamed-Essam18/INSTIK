import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "@/lib/security/headers";

const get = (h: { key: string; value: string }[], key: string) => h.find((x) => x.key === key)?.value;

describe("security headers (FR-013)", () => {
  const prod = securityHeaders({ production: true, enforceCsp: true });

  it("has HSTS (production), frame, nosniff, referrer and permissions policies", () => {
    expect(get(prod, "Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
    expect(get(prod, "X-Frame-Options")).toBe("DENY");
    expect(get(prod, "X-Content-Type-Options")).toBe("nosniff");
    expect(get(prod, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(get(prod, "Permissions-Policy")).toMatch(/camera=\(\).*microphone=\(\).*geolocation=\(\)/);
  });

  it("does not send HSTS outside production", () => {
    expect(get(securityHeaders({ production: false, enforceCsp: false }), "Strict-Transport-Security")).toBeUndefined();
  });

  it("the CSP forbids framing, plugins and a changed base, and covers Mux, Blob, Google and Stripe redirects", () => {
    const csp = get(prod, "Content-Security-Policy")!;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toMatch(/media-src [^;]*https:\/\/stream\.mux\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.mux\.com/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/image\.mux\.com/);
    expect(csp).toMatch(/img-src [^;]*\.public\.blob\.vercel-storage\.com/);
    expect(csp).toMatch(/img-src [^;]*lh3\.googleusercontent\.com/);
    expect(csp).toMatch(/form-action [^;]*checkout\.stripe\.com/);
    expect(csp).toMatch(/form-action [^;]*accounts\.google\.com/);
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows 'unsafe-eval' only outside production", () => {
    expect(contentSecurityPolicy({ production: true })).not.toContain("'unsafe-eval'");
    expect(contentSecurityPolicy({ production: false })).toContain("'unsafe-eval'");
  });

  it("is report-only until CSP_ENFORCE is true", () => {
    const soft = securityHeaders({ production: true, enforceCsp: false });
    expect(get(soft, "Content-Security-Policy")).toBeUndefined();
    expect(get(soft, "Content-Security-Policy-Report-Only")).toBeTruthy();
    expect(get(prod, "Content-Security-Policy-Report-Only")).toBeUndefined();
  });

  it("allows no wildcard source for scripts and no framing at all", () => {
    const csp = contentSecurityPolicy({ production: true });
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/);
    expect(csp).not.toMatch(/(^|; )(script-src|default-src)[^;]*\*/);
    expect(csp).toContain("frame-src 'none'");
  });

  it("is applied to every path by next.config.ts", async () => {
    const config = (await import("../../../next.config")).default;
    const rules = await config.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    expect(rules[0].headers.map((h) => h.key)).toEqual(expect.arrayContaining(["X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy"]));
  });
});
