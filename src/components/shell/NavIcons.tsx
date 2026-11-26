import type { ReactNode } from "react";
import type { NavKey } from "./nav-items";

// Line icons from docs/design/NavPhone.dc.html: 24x24, 2px strokes, round caps and joins, decorative.
function Icon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

type P = { size?: number };

export const LibraryIcon = ({ size = 22 }: P) => (
  <Icon size={size}>
    <rect x="3" y="4" width="18" height="14" rx="3" />
    <path d="M10 8.5v5l4-2.5z" fill="currentColor" />
    <path d="M7 21h10" />
  </Icon>
);

export const RoadmapIcon = ({ size = 22 }: P) => (
  <Icon size={size}>
    <path d="M4 20c4 0 4-6 8-6s4-6 8-6" />
    <circle cx="4" cy="20" r="1.6" fill="currentColor" />
    <path d="M20 4v6M20 4l3 1.5L20 7" />
  </Icon>
);

export const HostsIcon = ({ size = 22 }: P) => (
  <Icon size={size}>
    <circle cx="9" cy="9" r="3.2" />
    <path d="M3.5 19c1-3.2 3-4.8 5.5-4.8s4.5 1.6 5.5 4.8" />
    <circle cx="17" cy="8" r="2.4" />
    <path d="M16.5 13.2c2.2.1 3.6 1.5 4.3 4" />
  </Icon>
);

export const HowItWorksIcon = ({ size = 22 }: P) => (
  <Icon size={size}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </Icon>
);

export const PricingIcon = ({ size = 22 }: P) => (
  <Icon size={size}>
    <path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" />
    <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" />
  </Icon>
);

export const navIcons: Record<NavKey, (props: P) => ReactNode> = {
  library: LibraryIcon,
  roadmap: RoadmapIcon,
  hosts: HostsIcon,
  "how-it-works": HowItWorksIcon,
  pricing: PricingIcon,
};
