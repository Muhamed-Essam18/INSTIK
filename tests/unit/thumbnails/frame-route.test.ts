import { generateKeyPairSync } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
  const { contentDb } = await import("../../helpers/content-db");
  return { db: () => contentDb.db };
});
const mocks = vi.hoisted(() => ({ env: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: mocks.env }));

import { GET } from "@/app/api/thumbnails/[videoId]/frame/route";
import { contentDb } from "../../helpers/content-db";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const privateB64 = Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" }).toString()).toString("base64");

const code = "arz";
const call = (id: string, query = "") =>
  GET(new Request(`http://localhost/api/thumbnails/${id}/frame${query}`), { params: Promise.resolve({ videoId: id }) } as never);

function addVideo(slug: string, extra: Record<string, unknown> = {}) {
  const host = contentDb.state.hosts.find((h) => h.languageCode === code)!;
  return contentDb.addVideo({ languageCode: code, slug, hostId: host.id, status: "APPROVED", playbackId: "pb123", durationSeconds: 60, ...extra });
}

beforeEach(() => {
  contentDb.reset();
  mocks.env.mockReset();
  mocks.env.mockReturnValue({ MUX_SIGNING_KEY_ID: "kid", MUX_SIGNING_PRIVATE_KEY: privateB64 });
});

describe("the frame route", () => {
  it("redirects an Approved free video to its frame, cacheable", async () => {
    const v = addVideo("free-one");
    const res = await call(v.id);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://image.mux.com/pb123/thumbnail.jpg?time=15&width=640&fit_mode=smartcrop");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
  });

  it("signs the frame of an Approved full-access video", async () => {
    const v = addVideo("full-one", { level: 3, levelOrder: 99 });
    const res = await call(v.id);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toContain("&token=");
  });

  it("uses a valid t and ignores one outside the video", async () => {
    const v = addVideo("moment");
    expect((await call(v.id, "?t=20")).headers.get("Location")).toContain("time=20");
    expect((await call(v.id, "?t=900")).headers.get("Location")).toContain("time=15");
    expect((await call(v.id, "?t=abc")).headers.get("Location")).toContain("time=15");
  });

  it.each(["DRAFT", "UPLOADING", "PROCESSING", "IN_REVIEW", "CHANGES_REQUESTED", "REJECTED"])("answers 404 for a video that is %s", async (status) => {
    const v = addVideo(`hidden-${status}`, { status });
    const res = await call(v.id);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toMatch(/token|pb123|mux/i);
  });

  it("answers 404 for a soft-deleted video, an unknown one, and one with no Mux id or no signing key", async () => {
    expect((await call(addVideo("gone", { deletedAt: new Date() }).id)).status).toBe(404);
    expect((await call("no-such-video")).status).toBe(404);
    expect((await call(addVideo("no-id", { playbackId: null }).id)).status).toBe(404);
    mocks.env.mockReturnValue({});
    expect((await call(addVideo("no-key", { level: 3, levelOrder: 99 }).id)).status).toBe(404);
  });
});
