"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navIcons } from "./NavIcons";
import { isCurrent, navItems } from "./nav-items";
import { languageSlugFromPathname } from "@/lib/routes";

type Variant = "sidebar" | "tabs";

const listClass: Record<Variant, string> = {
  sidebar: "m-0 flex list-none flex-col gap-1.5 p-0",
  tabs: "m-0 flex list-none p-0",
};

function itemClass(variant: Variant, current: boolean): string {
  if (variant === "tabs") {
    return `flex min-h-11 flex-1 flex-col items-center gap-[3px] pt-2 pb-1.5 text-[11px] font-semibold no-underline hover:text-ink ${
      current ? "text-ink" : "text-slate"
    }`;
  }
  return `flex min-h-11 items-center gap-3 rounded-md px-3.5 py-2.5 text-label no-underline hover:text-ink ${
    current ? "bg-coral-tint text-ink" : "text-slate"
  }`;
}

/** The five items, shared by the sidebar and the phone tab bar; only the classes differ. */
function Items({ variant, pathname, defaultSlug }: { variant: Variant; pathname: string | null; defaultSlug: string }) {
  const slug = (pathname ? languageSlugFromPathname(pathname) : undefined) ?? defaultSlug;
  return (
    <nav aria-label="Main">
      <ul className={listClass[variant]}>
        {navItems.map((item) => {
          const current = pathname !== null && isCurrent(item.key, pathname);
          const Icon = navIcons[item.key];
          return (
            <li key={item.key} className={variant === "tabs" ? "flex flex-1" : undefined}>
              <Link
                href={item.href(slug)}
                aria-current={current ? "page" : undefined}
                aria-label={variant === "tabs" && item.shortLabel !== item.label ? item.label : undefined}
                className={itemClass(variant, current)}
              >
                {variant === "tabs" ? (
                  <span className={`flex rounded-pill px-3.5 py-[3px] ${current ? "bg-coral-tint" : ""}`}>
                    <Icon size={22} />
                  </span>
                ) : (
                  <Icon size={22} />
                )}
                <span>{variant === "tabs" ? item.shortLabel : item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function NavLinks({ variant, defaultSlug }: { variant: Variant; defaultSlug: string }) {
  return <Items variant={variant} pathname={usePathname()} defaultSlug={defaultSlug} />;
}

/** The same links with no current marker, shown while the pathname is not yet known. */
export function NavLinksFallback({ variant, defaultSlug }: { variant: Variant; defaultSlug: string }) {
  return <Items variant={variant} pathname={null} defaultSlug={defaultSlug} />;
}
