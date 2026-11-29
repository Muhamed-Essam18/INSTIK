import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WaitingThumbnails } from "@/components/thumbnails/WaitingThumbnails";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
const actions = vi.hoisted(() => ({ approveWaitingThumbnail: vi.fn(), declineWaitingThumbnail: vi.fn() }));
vi.mock("@/lib/thumbnails/actions", () => actions);

beforeEach(() => {
  for (const fn of [...Object.values(actions), nav.refresh]) fn.mockReset();
});
afterEach(cleanup);

const row = {
  videoId: "v1",
  title: "At the metro",
  creatorName: "Salma",
  currentUrl: "https://abc.public.blob.vercel-storage.com/old.jpg",
  waitingUrl: "https://abc.public.blob.vercel-storage.com/new.jpg",
  waitingLabel: "1920×1080",
};

describe("WaitingThumbnails", () => {
  it("says nothing is waiting in a calm voice", () => {
    render(<WaitingThumbnails items={[]} />);
    expect(screen.getByText("Nothing waiting. Every thumbnail is up to date.")).toBeTruthy();
  });

  it("shows the current and the new picture side by side with 44 px Approve and Decline buttons, in keyboard order", () => {
    render(<WaitingThumbnails items={[row]} />);
    expect(screen.getByAltText("Current thumbnail of At the metro")).toBeTruthy();
    expect(screen.getByAltText("New thumbnail of At the metro")).toBeTruthy();
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Approve", "Decline"]);
    for (const b of buttons) expect(b.className).toContain("min-h-11");
  });

  it("approves and refreshes", async () => {
    actions.approveWaitingThumbnail.mockResolvedValue({ ok: true });
    render(<WaitingThumbnails items={[row]} />);
    fireEvent.click(screen.getByRole("button", { name: /Approve/ }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    expect(actions.approveWaitingThumbnail).toHaveBeenCalledWith({ videoId: "v1" });
  });

  it("needs a note to decline, then sends it", async () => {
    actions.declineWaitingThumbnail.mockResolvedValue({ ok: true });
    render(<WaitingThumbnails items={[row]} />);
    fireEvent.click(screen.getByRole("button", { name: /Decline/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send note and decline" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/short note/);
    expect(actions.declineWaitingThumbnail).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Note for the creator (required)"), { target: { value: "Too much text." } });
    fireEvent.click(screen.getByRole("button", { name: "Send note and decline" }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    expect(actions.declineWaitingThumbnail).toHaveBeenCalledWith({ videoId: "v1", note: "Too much text." });
  });

  it("shows a failure as a kind message", async () => {
    actions.approveWaitingThumbnail.mockResolvedValue({ ok: false, message: "We couldn't find that video." });
    render(<WaitingThumbnails items={[row]} />);
    fireEvent.click(screen.getByRole("button", { name: /Approve/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn't find that video.");
  });
});
