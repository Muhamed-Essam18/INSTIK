import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestError } from "@/instrumentation";

afterEach(() => vi.restoreAllMocks());

const request = { path: "/learn/arabic-egyptian?email=ann@example.com", method: "GET", headers: {} };
const context = { routerKind: "App Router", routePath: "/learn/[language]", routeType: "render", renderSource: "react-server-components", revalidateReason: undefined } as never;

describe("onRequestError (SC-012)", () => {
  it("logs the route, error name and digest, and scrubs an email, a token and a connection string out of everything", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = Object.assign(new TypeError("could not send to ann@example.com using Bearer abcdefghijklmnopqrstuvwxyz0123456789 on postgres://u:pw@host/db"), { digest: "abc123" });
    await onRequestError(error, request as never, context);
    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({ event: "request-error", path: "/learn/[language]", errorName: "TypeError", digest: "abc123", kind: "render" });
    expect(line).not.toMatch(/ann@example\.com|abcdefghijklmnopqrstuvwxyz|postgres:\/\/|pw@host|could not send/);
  });

  it("never logs the message or the stack at all", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await onRequestError(new Error("a secret message"), request as never, context);
    expect(String(log.mock.calls[0][0])).not.toContain("a secret message");
    expect(String(log.mock.calls[0][0])).not.toContain("at ");
  });

  it("copes with a thrown value that is not an Error", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await onRequestError("boom ann@example.com", request as never, context);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ errorName: "string" });
  });
});
