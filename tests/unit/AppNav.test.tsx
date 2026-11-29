import { cleanup, render, screen, within } from "@testing-library/react";
import Link from "next/link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppFrame } from "@/components/shell/AppFrame";
import { pathname } from "../helpers/next-navigation";

vi.mock("next/navigation", () => import("../helpers/next-navigation"));
// The session-reading parts are async server components (their own tests cover them); here they are plain stand-ins.
vi.mock("@/components/shell/UserSlot", () => ({
  UserSlot: ({ variant }: { variant: string }) => <button aria-label={`Your account (${variant})`}>A</button>,
}));
vi.mock("@/components/shell/HoursPillSlot", () => ({
  HoursCardSlot: () => <Link href="/learn/arabic-egyptian/roadmap">Hours card</Link>,
  HoursPillSlot: () => <Link href="/learn/arabic-egyptian/roadmap">Hours pill</Link>,
  HoursPillFallback: () => <Link href="/learn/arabic-egyptian/roadmap">Hours pill</Link>,
}));

vi.mock("@/components/shell/GoalSlot", () => ({
  GoalSlot: ({ variant }: { variant: string }) => <div data-goal={variant} />,
}));

beforeEach(() => {
  pathname.value = "/learn/arabic-egyptian";
});
afterEach(cleanup);

function setup() {
  return render(
    <AppFrame>
      <main id="main" tabIndex={-1}>
        <a href="/inside">Inside</a>
      </main>
    </AppFrame>,
  );
}

// jsdom has no layout, so the CSS-hidden arrangement is still in the tree: `hidden: true` reaches both.
const mainNavs = () => screen.getAllByRole("navigation", { name: "Main", hidden: true });
const sidebar = () => document.querySelector("aside") as HTMLElement;
const topBar = () => document.querySelector("header") as HTMLElement;
const tabBar = () => mainNavs()[1];
const links = (root: HTMLElement) => within(root).getAllByRole("link", { hidden: true });
const labels = (root: HTMLElement) => links(root).map((a) => a.textContent);
const names = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>("a[href], button")].map((el) => el.getAttribute("aria-label") ?? el.textContent);

describe("AppNav: the daily goal strip (spec 014)", () => {
  it("puts the strip under the phone top bar, inside the phone-only header, once", () => {
    setup();
    const strips = document.querySelectorAll("[data-goal=strip]");
    expect(strips).toHaveLength(1);
    expect(topBar().contains(strips[0])).toBe(true);
    expect(topBar().className).toContain("lg:hidden");
    expect(sidebar().querySelector("[data-goal]")).toBeNull();
  });
});

describe("AppNav: one navigation, two arrangements", () => {
  it("has a sidebar for wide screens and a top bar and tab bar for phones, hidden by CSS only", () => {
    setup();
    expect(sidebar().className.split(" ")).toContain("hidden");
    expect(sidebar().className).toContain("lg:flex");
    expect(sidebar().className).toContain("sticky");
    expect(topBar().className).toContain("lg:hidden");
    expect(tabBar().parentElement!.className).toContain("lg:hidden");
    expect(mainNavs()).toHaveLength(2);
  });

  it("lists the same five items in the same order in both", () => {
    setup();
    const [wide, phone] = mainNavs();
    expect(labels(wide)).toEqual(["Library", "Roadmap", "Hosts", "How it works", "Pricing"]);
    expect(labels(phone)).toEqual(["Library", "Roadmap", "Hosts", "How", "Pricing"]);
    const hrefs = (nav: HTMLElement) => links(nav).map((a) => a.getAttribute("href"));
    expect(hrefs(wide)).toEqual(hrefs(phone));
    expect(hrefs(wide)).toEqual([
      "/learn/arabic-egyptian",
      "/learn/arabic-egyptian/roadmap",
      "/learn/arabic-egyptian/hosts",
      "/#how-it-works",
      "/pricing",
    ]);
  });

  it("names the fifth tab How it works for assistive technology", () => {
    setup();
    const tab = within(tabBar()).getByRole("link", { name: "How it works", hidden: true });
    expect(tab.textContent).toBe("How");
  });

  it("puts the wordmark, Hours card and account in the sidebar, and the pill and a photo-only account in the top bar", () => {
    setup();
    expect(within(sidebar()).getByRole("link", { name: "instik", hidden: true }).getAttribute("href")).toBe("/");
    expect(within(sidebar()).getByText("Hours card")).toBeTruthy();
    expect(within(sidebar()).getByRole("button", { name: "Your account (sidebar)", hidden: true })).toBeTruthy();
    expect(within(topBar()).getByText("instik")).toBeTruthy();
    expect(within(topBar()).getByText("Hours pill")).toBeTruthy();
    expect(within(topBar()).getByRole("button", { name: "Your account (bar)", hidden: true })).toBeTruthy();
  });

  it("holds the top bar row and then the daily goal strip, in that order", () => {
    setup();
    expect(topBar().children).toHaveLength(2);
    expect((topBar().children[1] as HTMLElement).dataset.goal).toBe("strip");
  });

  it("keeps the page between the top bar and the tab bar so nothing is covered", () => {
    setup();
    const content = screen.getByRole("main", { hidden: true }).parentElement as HTMLElement;
    expect(content.className).toContain("pb-24");
    expect(content.className).toContain("lg:pb-0");
  });
});

describe("AppNav: current page", () => {
  const current = (nav: HTMLElement) =>
    links(nav)
      .filter((a) => a.getAttribute("aria-current") === "page")
      .map((a) => a.textContent);

  it.each([
    ["/learn/arabic-egyptian", "Library"],
    ["/learn/arabic-egyptian/roadmap", "Roadmap"],
    ["/learn/arabic-egyptian/hosts/omar", "Hosts"],
    ["/pricing", "Pricing"],
  ])("%s marks %s in both arrangements", (path, label) => {
    pathname.value = path;
    setup();
    const [wide, phone] = mainNavs();
    expect(current(wide)).toEqual([label]);
    expect(current(phone)).toEqual([label]);
  });

  it("marks How it works on the landing page (short label in the tab bar)", () => {
    pathname.value = "/";
    setup();
    const [wide, phone] = mainNavs();
    expect(current(wide)).toEqual(["How it works"]);
    expect(current(phone)).toEqual(["How"]);
  });

  it("marks nothing on pages that are not one of the five", () => {
    pathname.value = "/settings";
    setup();
    for (const nav of mainNavs()) expect(current(nav)).toEqual([]);
  });

  it("puts the soft coral pill behind the current tab icon only", () => {
    pathname.value = "/pricing";
    setup();
    const pills = links(tabBar()).map((a) => a.querySelector("span")!.className.includes("bg-coral-tint"));
    expect(pills).toEqual([false, false, false, false, true]);
  });
});

describe("AppNav: keyboard and screen reader access", () => {
  const focusable = () => [...document.querySelectorAll<HTMLElement>("a[href], button")];

  it("starts with the skip link to the main content", () => {
    setup();
    const first = focusable()[0];
    expect(first.textContent).toBe("Skip to main content");
    expect(first.getAttribute("href")).toBe("#main");
  });

  it("orders the sidebar: wordmark, five items, Hours card, account, and then the page", () => {
    setup();
    expect(names(sidebar())).toEqual([
      "instik",
      "Library",
      "Roadmap",
      "Hosts",
      "How it works",
      "Pricing",
      "Hours card",
      "Your account (sidebar)",
    ]);
    const all = focusable();
    expect(all.indexOf(sidebar().querySelector("button")!)).toBeLessThan(all.findIndex((el) => el.textContent === "Inside"));
  });

  it("orders the phone bars: wordmark, pill, account, then the page, then the tabs", () => {
    setup();
    expect(names(topBar())).toEqual(["instik", "Hours pill", "Your account (bar)"]);
    const all = focusable();
    const inside = all.findIndex((el) => el.textContent === "Inside");
    expect(inside).toBeGreaterThan(all.indexOf(topBar().querySelector("a")!));
    expect(all.indexOf(links(tabBar())[0])).toBeGreaterThan(inside);
  });

  it("gives every item a 44px target and never removes the outline, so the shared focus ring shows", () => {
    setup();
    for (const nav of mainNavs()) {
      for (const link of links(nav)) {
        expect(link.className).toContain("min-h-11");
        expect(link.className).not.toContain("outline-none");
      }
    }
    expect(sidebar().querySelector("a")!.className).toContain("min-h-11");
    expect(topBar().querySelector("a")!.className).toContain("min-h-11");
  });

  it("marks icons decorative and sets aria-current only on the current item", () => {
    setup();
    for (const svg of document.querySelectorAll("nav svg")) expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(document.querySelectorAll("[aria-current]")).toHaveLength(2);
  });
});
