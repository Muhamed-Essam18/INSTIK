import type { ReactNode } from "react";
import { AppNav } from "./AppNav";
import { SkipLink } from "./SkipLink";

/** The skip link and the one navigation around a page. Used by the single (app) layout and the 404 page. */
export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <SkipLink />
      <AppNav>{children}</AppNav>
    </>
  );
}
