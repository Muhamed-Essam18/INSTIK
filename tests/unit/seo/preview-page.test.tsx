import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoPreviewScreen } from "@/components/screens/VideoPreviewScreen";
import { contentDb } from "../../helpers/content-db";

vi.mock("@/lib/db", async () => {
  const { contentDb } = await import("../../helpers/content-db");
  return { db: () => contentDb.db };
});
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

afterEach(cleanup);
beforeEach(() => contentDb.reset());

const slug = "arabic-egyptian";
const render_ = async (video: string) => render(await VideoPreviewScreen({ params: Promise.resolve({ language: slug, slug: video }) }));

describe("the public video preview (FR-049)", () => {
  it("shows title, stage, host and Sign in to watch, with the return address on the gated watch page", async () => {
    await render_("at-the-cafe");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("At the café");
    expect(screen.getAllByText(/Follow it/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /Salma/ }).length).toBeGreaterThan(0);
    const signIn = screen.getByRole("link", { name: "Sign in to watch" });
    expect(decodeURIComponent(signIn.getAttribute("href")!)).toContain("/learn/arabic-egyptian/watch/at-the-cafe");
    expect(screen.getByText("Only time spent watching while signed in counts toward your hours.")).toBeTruthy();
  });

  it("says free for one of the first three of its stage and part of full access for a later one", async () => {
    await render_("at-the-cafe");
    expect(screen.getByText(/This one is free/)).toBeTruthy();
    cleanup();
    await render_("taking-a-microbus");
    expect(screen.getByText(/Part of full access/)).toBeTruthy();
    expect(screen.queryByText("Free")).toBeNull();
  });

  it("shows no player, no playback id and no token", async () => {
    const { container } = await render_("at-the-cafe");
    expect(container.querySelector("video, mux-player, iframe")).toBeNull();
    expect(container.innerHTML).not.toMatch(/playback|sample-playback-id|token=/i);
  });

  it.each(["DRAFT", "UPLOADING", "PROCESSING", "IN_REVIEW", "CHANGES_REQUESTED", "REJECTED", "REMOVED"])("answers not-found for a %s video", async (status) => {
    contentDb.setStatus(slug === "arabic-egyptian" ? "arz" : slug, "at-the-cafe", status);
    await expect(render_("at-the-cafe")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("answers not-found for a soft-deleted video and an unknown one", async () => {
    contentDb.setDeletedAt("arz", "at-the-cafe", new Date());
    await expect(render_("at-the-cafe")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(render_("no-such-video")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
