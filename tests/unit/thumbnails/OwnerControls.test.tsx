import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OwnerThumbnailControls } from "@/components/thumbnails/OwnerThumbnailControls";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
const actions = vi.hoisted(() => ({
  setFrameMoment: vi.fn(),
  setOwnerThumbnail: vi.fn(),
  removeOwnerThumbnail: vi.fn(),
  setCreatorThumbnail: vi.fn(),
  removeCreatorThumbnail: vi.fn(),
  cancelWaitingThumbnail: vi.fn(),
}));
vi.mock("@/lib/thumbnails/actions", () => actions);

beforeEach(() => {
  for (const fn of [...Object.values(actions), nav.refresh]) fn.mockReset();
});
afterEach(cleanup);

const base = {
  videoId: "v1",
  title: "At the metro",
  current: { kind: "frame" as const, src: "/api/thumbnails/v1/preview?t=15&v=0" },
  creatorImage: null,
  ownerImage: null,
  durationSeconds: 60,
  moment: null,
};

describe("OwnerThumbnailControls", () => {
  it("shows what learners see, the default moment and a labelled number input", () => {
    render(<OwnerThumbnailControls {...base} />);
    expect(screen.getByText("Learners will see")).toBeTruthy();
    expect(screen.getByText("A frame from the video")).toBeTruthy();
    expect(screen.getByText(/The default is 15 s in/)).toBeTruthy();
    const input = screen.getByLabelText(/Frame at/) as HTMLInputElement;
    expect(input.type).toBe("number");
    expect(input.value).toBe("15");
    for (const name of ["Show this frame", "Save moment", "Use the default"]) expect(screen.getByRole("button", { name }).className).toContain("min-h-11");
  });

  it("says the creator's own image comes first when there is one", () => {
    const url = "https://abc.public.blob.vercel-storage.com/c.jpg";
    render(<OwnerThumbnailControls {...base} current={{ kind: "creator", src: url }} creatorImage={{ url, width: 1920, height: 1080, bytes: 1 }} />);
    expect(screen.getByText("The creator added their own image, which comes first.")).toBeTruthy();
  });

  it("loads the frame for the typed second through the preview route", () => {
    render(<OwnerThumbnailControls {...base} />);
    fireEvent.change(screen.getByLabelText(/Frame at/), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Show this frame" }));
    const img = screen.getByAltText("The video at 12 seconds");
    expect(img.getAttribute("src")).toMatch(/^\/api\/thumbnails\/v1\/preview\?t=12&v=/);
  });

  it("refuses a moment outside the video with the kind message and does not show a frame", () => {
    render(<OwnerThumbnailControls {...base} />);
    fireEvent.change(screen.getByLabelText(/Frame at/), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Show this frame" }));
    expect(screen.getByRole("alert").textContent).toBe("Pick a moment inside the video (0 to 60 seconds).");
    expect(screen.queryByAltText(/The video at/)).toBeNull();
  });

  it("saves the moment and shows it, then goes back to the default", async () => {
    actions.setFrameMoment.mockResolvedValueOnce({ ok: true, seconds: 12 }).mockResolvedValueOnce({ ok: true, seconds: null });
    render(<OwnerThumbnailControls {...base} />);
    fireEvent.change(screen.getByLabelText(/Frame at/), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save moment" }));
    await waitFor(() => expect(screen.getByText(/your saved pick is 12 s/)).toBeTruthy());
    expect(actions.setFrameMoment).toHaveBeenCalledWith({ videoId: "v1", seconds: 12 });
    fireEvent.click(screen.getByRole("button", { name: "Use the default" }));
    await waitFor(() => expect(actions.setFrameMoment).toHaveBeenLastCalledWith({ videoId: "v1", seconds: null }));
  });

  it("shows the server's message when a moment is refused", async () => {
    actions.setFrameMoment.mockResolvedValue({ ok: false, message: "Pick a moment inside the video (0 to 60 seconds)." });
    render(<OwnerThumbnailControls {...base} />);
    fireEvent.click(screen.getByRole("button", { name: "Save moment" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Pick a moment/);
  });

  it("says the frame can be picked once the video is processed", () => {
    render(<OwnerThumbnailControls {...base} durationSeconds={null} current={{ kind: "none" }} />);
    expect(screen.getByText("The frame can be picked once the video has been processed.")).toBeTruthy();
    expect(screen.queryByLabelText(/Frame at/)).toBeNull();
  });
});
