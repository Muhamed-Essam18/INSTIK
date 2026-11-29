import type { ReactNode } from "react";
import { AppFrame } from "@/components/shell/AppFrame";

/** The one layout for every learner and marketing page: the same navigation everywhere. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
