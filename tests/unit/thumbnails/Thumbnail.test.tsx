import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Thumbnail } from "@/components/thumbnails/Thumbnail";

afterEach(cleanup);

const box = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe("Thumbnail", () => {
  it("draws an uploaded picture with the title as its alt text, filling a 16:9 box", () => {
    const { container } = render(<Thumbnail thumbnail={{ kind: "creator", src: "https://abc.public.blob.vercel-storage.com/a.jpg" }} title="Ordering coffee" />);
    const img = screen.getByAltText("Ordering coffee");
    expect(img.tagName).toBe("IMG");
    expect(img.className).toContain("object-cover");
    expect(box(container).className).toContain("aspect-video");
  });

  it("draws an owner picture the same way", () => {
    render(<Thumbnail thumbnail={{ kind: "owner", src: "https://abc.public.blob.vercel-storage.com/o.jpg" }} title="Owner pic" />);
    expect(screen.getByAltText("Owner pic")).toBeTruthy();
  });

  it("draws a frame as a lazy plain image", () => {
    render(<Thumbnail thumbnail={{ kind: "frame", src: "/api/thumbnails/v1/frame?t=1&v=0" }} title="A frame" />);
    const img = screen.getByAltText("A frame");
    expect(img.getAttribute("src")).toBe("/api/thumbnails/v1/frame?t=1&v=0");
    expect(img.getAttribute("loading")).toBe("lazy");
  });

  it("shows the placeholder at once for none, with no image and no text", () => {
    const { container } = render(<Thumbnail thumbnail={{ kind: "none" }} title="Nothing yet" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-placeholder]")).not.toBeNull();
    expect(container.textContent).toBe("");
    expect(box(container).className).toContain("aspect-video");
  });

  it("swaps to the placeholder in the same box when the picture fails to load", () => {
    const { container } = render(<Thumbnail thumbnail={{ kind: "frame", src: "/f" }} title="Broken" />);
    fireEvent.error(screen.getByAltText("Broken"));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-placeholder]")).not.toBeNull();
    expect(box(container).className).toContain("aspect-video");
  });

  it("swaps an uploaded picture too, and keeps the pills on top", () => {
    const { container } = render(
      <Thumbnail thumbnail={{ kind: "creator", src: "https://abc.public.blob.vercel-storage.com/a.jpg" }} title="Broken upload">
        <span>Full access</span>
      </Thumbnail>,
    );
    fireEvent.error(screen.getByAltText("Broken upload"));
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Full access")).toBeTruthy();
  });
});
