import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/csp-report/route";

afterEach(() => vi.restoreAllMocks());

describe("the CSP report endpoint", () => {
  it("logs only the directive and the blocked host and answers 204", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const body = JSON.stringify({ "csp-report": { "effective-directive": "img-src", "blocked-uri": "https://evil.example/path?token=abcdefghijklmnopqrstuvwxyz123456", "document-uri": "https://instik.online/learn?email=a@b.co" } });
    const res = await POST(new Request("http://x/api/csp-report", { method: "POST", body }));
    expect(res.status).toBe(204);
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain("img-src");
    expect(line).toContain("evil.example");
    expect(line).not.toMatch(/token|abcdefghijklmnop|a@b\.co|instik\.online/);
  });

  it("answers 204 for junk without logging", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    expect((await POST(new Request("http://x/api/csp-report", { method: "POST", body: "not json" }))).status).toBe(204);
    expect(log).not.toHaveBeenCalled();
  });
});
