import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const order = vi.hoisted(() => [] as string[]);
const mocks = vi.hoisted(() => ({
  signOutAction: vi.fn(),
  clearDraft: vi.fn(),
  clearDeviceChoices: vi.fn(),
}));

vi.mock("@/lib/auth/actions", () => ({ signOutAction: mocks.signOutAction }));
vi.mock("@/lib/onboarding/draft-storage", () => ({ clearDraft: mocks.clearDraft }));
vi.mock("@/lib/player/device-import", () => ({ clearDeviceChoices: mocks.clearDeviceChoices }));

import { AccountButton } from "@/components/shell/AccountButton";

beforeEach(() => {
  order.length = 0;
  mocks.signOutAction.mockReset().mockImplementation(async () => void order.push("signOut"));
  mocks.clearDraft.mockReset().mockImplementation(() => void order.push("clearDraft"));
  mocks.clearDeviceChoices.mockReset().mockImplementation(() => void order.push("clearDeviceChoices"));
});
afterEach(cleanup);

const button = () => screen.getByRole("button", { name: "Your account" });
const open = () => fireEvent.click(button());

describe("AccountButton in the sidebar", () => {
  it("shows the name beside the photo, truncated, and names the button with it", () => {
    render(<AccountButton initial="M" name="Muhamed Essam" image="https://lh3.googleusercontent.com/a/p" />);
    const b = screen.getByRole("button", { name: "Your account, Muhamed Essam" });
    expect(b.textContent).toBe("Muhamed Essam");
    expect(b.querySelector("span.truncate")).not.toBeNull();
    expect(b.className).toContain("min-h-11");
  });

  it("opens the menu upward so it is not cut off at the bottom of the screen", () => {
    render(<AccountButton initial="M" name="Muhamed Essam" menuPlacement="above" />);
    fireEvent.click(screen.getByRole("button", { name: /Your account/ }));
    expect(screen.getByRole("menu").className).toContain("bottom-full");
    expect(screen.getByRole("menu").className).not.toContain("top-full");
  });

  it("opens the menu below by default, as in the phone top bar", () => {
    render(<AccountButton initial="M" />);
    open();
    expect(screen.getByRole("menu").className).toContain("top-full");
  });

  it("still closes on Escape and returns focus to the button", () => {
    render(<AccountButton initial="M" name="Muhamed Essam" menuPlacement="above" />);
    const b = screen.getByRole("button", { name: /Your account/ });
    fireEvent.click(b);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(b);
  });
});

describe("AccountButton photo", () => {
  const photo = "https://lh3.googleusercontent.com/a/photo=s96-c";

  it("shows the photo with alt text and a fixed size instead of the initial", () => {
    render(<AccountButton initial="A" image={photo} />);
    const img = screen.getByAltText("Your profile photo");
    expect(img.getAttribute("width")).toBe("44");
    expect(img.getAttribute("height")).toBe("44");
    expect(button().textContent).toBe("");
  });

  it("shows the initial when there is no photo", () => {
    render(<AccountButton initial="A" image={null} />);
    expect(screen.queryByAltText("Your profile photo")).toBeNull();
    expect(button().textContent).toBe("A");
  });

  it("falls back to the initial when the photo fails to load", () => {
    render(<AccountButton initial="A" image={photo} />);
    fireEvent.error(screen.getByAltText("Your profile photo"));
    expect(screen.queryByAltText("Your profile photo")).toBeNull();
    expect(button().textContent).toBe("A");
  });
});

describe("AccountButton", () => {
  it("shows the initial and starts closed", () => {
    render(<AccountButton initial="A" />);
    expect(button().textContent).toBe("A");
    expect(button().getAttribute("aria-haspopup")).toBe("menu");
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens a menu with exactly Settings and Sign out", () => {
    render(<AccountButton initial="A" />);
    open();
    expect(button().getAttribute("aria-expanded")).toBe("true");
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Settings", "Sign out"]);
    expect(screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href")).toBe("/settings");
  });

  it("puts the role's panel entries first, before Settings and Sign out", () => {
    render(<AccountButton initial="A" panels={[{ label: "Creator panel", href: "/creator" }]} />);
    open();
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Creator panel", "Settings", "Sign out"]);
    expect(screen.getByRole("menuitem", { name: "Creator panel" }).getAttribute("href")).toBe("/creator");
  });

  it("focuses the first item when it opens and moves with the arrow keys, Home and End", () => {
    render(<AccountButton initial="A" />);
    open();
    const [settings, signOut] = screen.getAllByRole("menuitem");
    expect(document.activeElement).toBe(settings);
    fireEvent.keyDown(settings, { key: "ArrowDown" });
    expect(document.activeElement).toBe(signOut);
    fireEvent.keyDown(signOut, { key: "ArrowDown" });
    expect(document.activeElement).toBe(settings);
    fireEvent.keyDown(settings, { key: "ArrowUp" });
    expect(document.activeElement).toBe(signOut);
    fireEvent.keyDown(signOut, { key: "Home" });
    expect(document.activeElement).toBe(settings);
    fireEvent.keyDown(settings, { key: "End" });
    expect(document.activeElement).toBe(signOut);
  });

  it("closes on Escape and returns focus to the button", () => {
    render(<AccountButton initial="A" />);
    open();
    fireEvent.keyDown(screen.getAllByRole("menuitem")[0], { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("closes on an outside click and when tabbing out", () => {
    render(
      <div>
        <AccountButton initial="A" />
        <p>elsewhere</p>
      </div>,
    );
    open();
    fireEvent.mouseDown(screen.getByText("elsewhere"));
    expect(screen.queryByRole("menu")).toBeNull();
    open();
    fireEvent.keyDown(screen.getAllByRole("menuitem")[0], { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("gives every item at least 44px of height", () => {
    render(<AccountButton initial="A" />);
    open();
    for (const item of screen.getAllByRole("menuitem")) expect(item.className).toContain("min-h-11");
  });

  it("clears the draft and the device choices before signing out, in that order", async () => {
    render(<AccountButton initial="A" />);
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(order).toEqual(["clearDraft", "clearDeviceChoices", "signOut"]));
  });

  it("still signs out when clearing the device throws", async () => {
    mocks.clearDraft.mockImplementation(() => {
      throw new Error("storage blocked");
    });
    render(<AccountButton initial="A" />);
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => expect(mocks.signOutAction).toHaveBeenCalled());
  });
});
