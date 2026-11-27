import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { VideoCard } from "@/components/library/VideoCard";
import type { LibraryVideo } from "@/lib/content/search";

afterEach(cleanup);

const video: LibraryVideo = {
  slug: "at-the-cafe",
  title: "At the café",
  stage: "follow-it",
  stageLabel: "Follow it",
  topic: "food",
  minutes: 8,
  hostName: "Salma",
  hostSlug: "salma",
  searchKey: "at the cafe salma",
  watched: false,
  access: "free",
};

describe("VideoCard", () => {
  it("is one link to the watch page with stage, title, length and host", () => {
    render(<VideoCard languageSlug="arabic-egyptian" video={video} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/learn/arabic-egyptian/watch/at-the-cafe");
    expect(link.textContent).toContain("Follow it");
    expect(link.textContent).toContain("At the café");
    expect(link.textContent).toContain("8 min · with Salma");
  });

  it("shows the Watched label only when watched", () => {
    const { rerender } = render(<VideoCard languageSlug="arabic-egyptian" video={video} />);
    expect(screen.queryByText("Watched")).toBeNull();
    rerender(<VideoCard languageSlug="arabic-egyptian" video={{ ...video, watched: true }} />);
    expect(screen.getByText("Watched")).toBeTruthy();
  });
});

describe("VideoCard thumbnail (spec 13)", () => {
  it("shows the placeholder card, not the old [Thumbnail] label, when the video has no picture", () => {
    const { container } = render(<VideoCard languageSlug="arabic-egyptian" video={video} />);
    expect(container.textContent).not.toContain("[Thumbnail]");
    expect(container.querySelector("[data-placeholder]")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows the video's own picture, keeps the pills on top and keeps a fixed 16:9 box", () => {
    const { container } = render(
      <VideoCard languageSlug="arabic-egyptian" video={{ ...video, access: "full", thumbnail: { kind: "frame", src: "/api/thumbnails/v1/frame?t=2&v=0" } }} locked />,
    );
    expect(screen.getByAltText("At the café").getAttribute("src")).toBe("/api/thumbnails/v1/frame?t=2&v=0");
    expect(container.textContent).toContain("Full access");
    expect(container.textContent).toContain("Follow it");
    expect(container.querySelector(".aspect-video")).not.toBeNull();
  });

  it("keeps the same 16:9 box when the picture fails to load", () => {
    const { container } = render(<VideoCard languageSlug="arabic-egyptian" video={{ ...video, thumbnail: { kind: "frame", src: "/f" } }} />);
    fireEvent.error(screen.getByAltText("At the café"));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".aspect-video [data-placeholder]")).not.toBeNull();
  });
});
