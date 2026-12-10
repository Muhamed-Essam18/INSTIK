import { afterEach, describe, expect, it, vi } from "vitest";
import { errorReference, safeLog } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

function logged(fields: Record<string, unknown>, event = "test") {
  const spy = vi.spyOn(console, "log").mockImplementation(() => {});
  safeLog(event, fields);
  return String(spy.mock.calls[0][0]);
}

describe("safeLog", () => {
  it("never writes an email, a bearer token, a connection string or a request body", () => {
    const line = logged({
      path: "/learn/arabic-egyptian?email=ann@example.com",
      errorName: "Error for ann@example.com",
      kind: "Bearer abcdefghijklmnopqrstuvwxyz0123456789",
      digest: "postgres://user:pass@host/db",
      body: { password: "hunter2", email: "ann@example.com" },
      email: "ann@example.com",
    }, "failed for ann@example.com");
    expect(line).not.toMatch(/ann@example\.com/);
    expect(line).not.toMatch(/abcdefghijklmnopqrstuvwxyz/);
    expect(line).not.toMatch(/postgres:\/\//);
    expect(line).not.toMatch(/hunter2/);
    expect(line).not.toContain("body");
  });

  it("keeps the allow-listed fields and drops the query string", () => {
    const o = JSON.parse(logged({ path: "/a/b?x=1#h", errorName: "TypeError", ms: 12 }));
    expect(o).toMatchObject({ event: "test", path: "/a/b", errorName: "TypeError", ms: 12 });
  });
});

describe("errorReference", () => {
  it("returns a short clean reference or null", () => {
    expect(errorReference("abc-123_def!")).toBe("abc123def");
    expect(errorReference(undefined)).toBeNull();
  });
});
