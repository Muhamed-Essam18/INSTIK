import { describe, expect, it } from "vitest";
import { isCurrent, navItems, type NavKey } from "@/components/shell/nav-items";

const keys = navItems.map((i) => i.key);
const currentFor = (path: string): NavKey[] => keys.filter((k) => isCurrent(k, path));

describe("navItems", () => {
  it("has the five items in the fixed order", () => {
    expect(navItems.map((i) => i.label)).toEqual(["Library", "Roadmap", "Hosts", "How it works", "Pricing"]);
  });

  it("shortens only How it works for the phone tabs", () => {
    expect(navItems.map((i) => i.shortLabel)).toEqual(["Library", "Roadmap", "Hosts", "How", "Pricing"]);
  });

  it("links to the given language and to fixed pages", () => {
    expect(navItems.map((i) => i.href("arabic-egyptian"))).toEqual([
      "/learn/arabic-egyptian",
      "/learn/arabic-egyptian/roadmap",
      "/learn/arabic-egyptian/hosts",
      "/#how-it-works",
      "/pricing",
    ]);
    expect(navItems[0].href("spanish")).toBe("/learn/spanish");
  });
});

describe("isCurrent", () => {
  it.each([
    ["/", ["how-it-works"]],
    ["/pricing", ["pricing"]],
    ["/pricing/", ["pricing"]],
    ["/learn/arabic-egyptian", ["library"]],
    ["/learn/arabic-egyptian/", ["library"]],
    ["/learn/arabic-egyptian/roadmap", ["roadmap"]],
    ["/learn/arabic-egyptian/hosts", ["hosts"]],
    ["/learn/arabic-egyptian/hosts/omar", ["hosts"]],
  ])("%s marks %j", (path, expected) => {
    expect(currentFor(path)).toEqual(expected);
  });

  it.each([
    "/learn/arabic-egyptian/watch/at-the-cafe",
    "/learn/arabic-egyptian/done",
    "/settings",
    "/settings/add-language",
    "/sign-in",
    "/onboarding",
    "/about",
    "/privacy",
    "/pricingx",
    "/learn/arabic-egyptian/roadmapx",
    "/learn/arabic-egyptian/hostsx",
    "/invite/abc",
  ])("%s marks nothing", (path) => {
    expect(currentFor(path)).toEqual([]);
  });

  it("never marks more than one item", () => {
    for (const path of ["/", "/pricing", "/learn/arabic-egyptian", "/learn/arabic-egyptian/hosts/omar", "/x"]) {
      expect(currentFor(path).length).toBeLessThanOrEqual(1);
    }
  });
});
