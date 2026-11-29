import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => {
  const { contentDb } = await import("../../helpers/content-db");
  return { db: () => contentDb.db };
});

import { getVideo } from "@/lib/content";
import { getLibraryVideos } from "@/lib/content/library";
import { getOwnVideo } from "@/lib/content/creator-reads";
import type { Actor } from "@/lib/roles/actor";
import { contentDb } from "../../helpers/content-db";

const code = "arz";
const slug = "arabic-egyptian";
const creator: Actor = { id: "user-ann", email: "a@x.com", name: "Ann", role: "creator" };
const owner: Actor = { id: "boss", email: "b@x.com", name: "Boss", role: "owner" };

function setup(extra: Record<string, unknown> = {}) {
  contentDb.reset();
  const host = contentDb.addHost({ languageCode: code, slug: "ann", name: "Ann", userId: "user-ann", story: "s", topics: ["Food"] });
  return contentDb.addVideo({ languageCode: code, slug: "ann-live", hostId: host.id, status: "APPROVED", playbackId: "pb123", durationSeconds: 60, access: "FULL", ...extra });
}

const query = (src: string) => new URL(src, "http://x").search;

describe("one thumbnail everywhere", () => {
  beforeEach(() => contentDb.reset());

  it("shows the same creator image to a learner, in the library, to the creator and to the owner", async () => {
    const v = setup();
    contentDb.addThumbnail({ videoId: v.id, slot: "CREATOR", url: "https://blob/c.jpg" });
    contentDb.addThumbnail({ videoId: v.id, slot: "OWNER", url: "https://blob/o.jpg" });
    const expected = { kind: "creator", src: "https://blob/c.jpg" };
    expect((await getVideo(slug, "ann-live"))?.thumbnail).toEqual(expected);
    expect((await getLibraryVideos(slug)).find((x) => x.slug === "ann-live")?.thumbnail).toEqual(expected);
    expect((await getOwnVideo(creator, v.id))?.thumbnail).toEqual(expected);
    expect((await getOwnVideo(owner, v.id))?.thumbnail).toEqual(expected);
  });

  it("falls to the owner image, then to a frame at the same moment and version, then to the placeholder", async () => {
    const v = setup({ thumbnailMoment: 12, thumbnailVersion: 3 });
    contentDb.addThumbnail({ videoId: v.id, slot: "OWNER", url: "https://blob/o.jpg" });
    expect((await getVideo(slug, "ann-live"))?.thumbnail).toEqual({ kind: "owner", src: "https://blob/o.jpg" });
    contentDb.state.thumbnails.length = 0;
    const learner = (await getVideo(slug, "ann-live"))?.thumbnail;
    const mine = (await getOwnVideo(creator, v.id))?.thumbnail;
    expect(learner?.kind).toBe("frame");
    expect(mine?.kind).toBe("frame");
    if (learner?.kind === "frame" && mine?.kind === "frame") {
      expect(query(learner.src)).toBe("?t=12&v=3");
      expect(query(mine.src)).toBe("?t=12&v=3");
    }
    v.playbackId = null;
    expect((await getVideo(slug, "ann-live"))?.thumbnail).toEqual({ kind: "none" });
    expect((await getOwnVideo(creator, v.id))?.thumbnail).toEqual({ kind: "none" });
  });

  it("keeps the thumbnail of a locked (full access) video, and never puts a Mux id in a page", async () => {
    const v = setup({ access: "FULL" });
    const learner = (await getVideo(slug, "ann-live"))?.thumbnail;
    expect(learner?.kind).toBe("frame");
    expect(JSON.stringify([learner, (await getOwnVideo(creator, v.id))?.thumbnail])).not.toContain("pb123");
  });

  it("shows the placeholder for a video that is not processed yet (no playback id or length)", async () => {
    const v = setup({ playbackId: null, durationSeconds: null, status: "IN_REVIEW" });
    expect((await getOwnVideo(creator, v.id))?.thumbnail).toEqual({ kind: "none" });
    v.playbackId = "pb123";
    expect((await getOwnVideo(creator, v.id))?.thumbnail).toEqual({ kind: "none" });
  });

  it("shows a creator their own picture before approval, and the owner's image as a stored fallback", async () => {
    const v = setup({ status: "IN_REVIEW" });
    contentDb.addThumbnail({ videoId: v.id, slot: "CREATOR", url: "https://blob/c.jpg" });
    contentDb.addThumbnail({ videoId: v.id, slot: "WAITING", url: "https://blob/w.jpg" });
    const own = await getOwnVideo(creator, v.id);
    expect(own?.thumbnail).toEqual({ kind: "creator", src: "https://blob/c.jpg" });
    expect(own?.thumbnailImages.waiting?.url).toBe("https://blob/w.jpg");
  });
});
