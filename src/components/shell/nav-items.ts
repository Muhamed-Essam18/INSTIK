import { hostsPath, howItWorksPath, languageSlugFromPathname, libraryPath, pricingPath, roadmapPath } from "@/lib/routes";

export type NavKey = "library" | "roadmap" | "hosts" | "how-it-works" | "pricing";

export type NavItem = {
  key: NavKey;
  label: string;
  /** The phone tab text; only How it works is shortened. */
  shortLabel: string;
  href: (slug: string) => string;
};

/** The five items, in the one fixed order used on every page. */
export const navItems: readonly NavItem[] = [
  { key: "library", label: "Library", shortLabel: "Library", href: libraryPath },
  { key: "roadmap", label: "Roadmap", shortLabel: "Roadmap", href: roadmapPath },
  { key: "hosts", label: "Hosts", shortLabel: "Hosts", href: hostsPath },
  { key: "how-it-works", label: "How it works", shortLabel: "How", href: () => howItWorksPath() },
  { key: "pricing", label: "Pricing", shortLabel: "Pricing", href: () => pricingPath() },
];

const trimSlash = (path: string) => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

/** Whether this item is the current page. Pages that match no item (a video, Settings, About) match none. */
export function isCurrent(key: NavKey, pathname: string): boolean {
  const path = trimSlash(pathname);
  if (key === "how-it-works") return path === "/";
  if (key === "pricing") return path === pricingPath();
  const slug = languageSlugFromPathname(path);
  if (!slug) return false;
  if (key === "library") return path === libraryPath(slug);
  if (key === "roadmap") return path === roadmapPath(slug);
  return path === hostsPath(slug) || path.startsWith(`${hostsPath(slug)}/`);
}
