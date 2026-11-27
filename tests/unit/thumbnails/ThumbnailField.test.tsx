import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThumbnailField } from "@/components/thumbnails/ThumbnailField";
import { jpeg, png } from "./images";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
const actions = vi.hoisted(() => ({ setCreatorThumbnail: vi.fn(), removeCreatorThumbnail: vi.fn(), cancelWaitingThumbnail: vi.fn() }));
vi.mock("@/lib/thumbnails/actions", () => actions);

beforeEach(() => {
  for (const fn of [...Object.values(actions), nav.refresh]) fn.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

// jsdom has no File.arrayBuffer, so the test gives its files one.
const file = (bytes: Uint8Array, name: string) => {
  const f = new File([bytes as BlobPart], name, { type: "image/jpeg" });
  Object.defineProperty(f, "arrayBuffer", { value: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  return f;
};
const picker = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const choose = async (f: File) => {
  fireEvent.change(picker(), { target: { files: [f] } });
};

const saved = { url: "https://abc.public.blob.vercel-storage.com/c.jpg", width: 1920, height: 1080, bytes: 1000 };

describe("ThumbnailField", () => {
  it("has a labelled file input that accepts the three types, and a 44 px target", () => {
    render(<ThumbnailField videoId="v1" />);
    expect(picker().getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
    const label = screen.getByText("Choose an image");
    expect(label.tagName).toBe("LABEL");
    expect(label.className).toContain("min-h-11");
    expect(screen.getByText("No image? We'll use a frame from your video, so it's never empty.")).toBeTruthy();
    expect(screen.getByText("16:9, at least 1280×720")).toBeTruthy();
  });

  it("shows a preview with the name, size and dimensions for a valid file and saves nothing", async () => {
    render(<ThumbnailField videoId="v1" />);
    await choose(file(jpeg(1920, 1080), "grandma-table.jpg"));
    expect(await screen.findByText("Preview")).toBeTruthy();
    expect(screen.getByText(/grandma-table\.jpg · 1920×1080 · /)).toBeTruthy();
    expect(actions.setCreatorThumbnail).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save image" }).className).toContain("min-h-11");
  });

  it.each([
    ["a text file", new TextEncoder().encode("hello hello hello"), "Please choose a JPEG, PNG or WebP picture."],
    ["a small picture", png(1000, 562), "That picture is too small. It needs to be at least 1280 by 720 pixels."],
    ["a wrong ratio", jpeg(1920, 1000), "That picture isn't 16:9. Please use a widescreen picture, like 1920 by 1080."],
  ])("refuses %s with its own kind message and keeps the old picture", async (_n, bytes, message) => {
    render(<ThumbnailField videoId="v1" saved={saved} shown={{ kind: "creator", src: saved.url }} title="Café" />);
    await choose(file(bytes, "x.jpg"));
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByText("Preview")).toBeNull();
    expect(document.querySelector("img")).not.toBeNull();
    expect(actions.setCreatorThumbnail).not.toHaveBeenCalled();
  });

  it("cancel clears the chosen file without saving", async () => {
    render(<ThumbnailField videoId="v1" />);
    await choose(file(jpeg(1920, 1080), "a.jpg"));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Preview")).toBeNull();
    expect(actions.setCreatorThumbnail).not.toHaveBeenCalled();
  });

  it("Save image sends the video and the file, then refreshes the page", async () => {
    actions.setCreatorThumbnail.mockResolvedValue({ ok: true, state: "saved" });
    render(<ThumbnailField videoId="v1" />);
    await choose(file(jpeg(1920, 1080), "a.jpg"));
    fireEvent.click(await screen.findByRole("button", { name: "Save image" }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    const form = actions.setCreatorThumbnail.mock.calls[0][0] as FormData;
    expect(form.get("videoId")).toBe("v1");
    expect((form.get("image") as File).name).toBe("a.jpg");
    expect((await screen.findByRole("status")).textContent).toBe("Saved.");
  });

  it("shows a save failure's message and keeps the choice", async () => {
    actions.setCreatorThumbnail.mockResolvedValue({ ok: false, message: "We couldn't save that picture. Your current one is still in place. Please try again." });
    render(<ThumbnailField videoId="v1" />);
    await choose(file(jpeg(1920, 1080), "a.jpg"));
    fireEvent.click(await screen.findByRole("button", { name: "Save image" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/still in place/);
    expect(screen.getByText("Preview")).toBeTruthy();
    expect(nav.refresh).not.toHaveBeenCalled();
  });

  it("Remove calls the action and refreshes", async () => {
    actions.removeCreatorThumbnail.mockResolvedValue({ ok: true });
    render(<ThumbnailField videoId="v1" saved={saved} shown={{ kind: "creator", src: saved.url }} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    expect(actions.removeCreatorThumbnail).toHaveBeenCalledWith({ videoId: "v1" });
  });

  it("on a live video says the new image is waiting, and that learners keep the current one", () => {
    render(<ThumbnailField videoId="v1" live saved={saved} waiting={{ ...saved, url: "https://abc.public.blob.vercel-storage.com/w.jpg" }} shown={{ kind: "creator", src: saved.url }} />);
    expect(screen.getByText("Waiting for review")).toBeTruthy();
    expect(screen.getByText("Learners keep seeing the current thumbnail until Instik approves your new image.")).toBeTruthy();
    expect(screen.getByText("Shown to learners")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Take back new image" })).toBeTruthy();
  });

  it("shows the owner's decline note", () => {
    render(<ThumbnailField videoId="v1" live saved={saved} declineNote="There is too much text on it." />);
    expect(screen.getByRole("status").textContent).toContain("There is too much text on it.");
  });

  it("says storage is not set up, and disables the picker", () => {
    render(<ThumbnailField videoId="v1" enabled={false} />);
    expect(screen.getByText(/Picture upload isn't set up yet/)).toBeTruthy();
    expect(picker().disabled).toBe(true);
  });

  it("on the upload screen reports the chosen file and leaves saving to the form", async () => {
    const onChosen = vi.fn();
    render(<ThumbnailField deferred onChosen={onChosen} saveState={{ kind: "failed", message: "We couldn't save that picture. Please try again." }} />);
    const f = file(jpeg(1920, 1080), "a.jpg");
    await choose(f);
    await screen.findByText("Preview");
    expect(onChosen).toHaveBeenCalledWith(f);
    expect(screen.queryByRole("button", { name: "Save image" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn't save/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onChosen).toHaveBeenLastCalledWith(null);
  });
});
