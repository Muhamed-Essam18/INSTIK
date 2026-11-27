"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { ResolvedThumbnail } from "@/lib/thumbnails/rules";
import { PlaceholderCard } from "./PlaceholderCard";

type Props = {
  thumbnail: ResolvedThumbnail;
  /** The video's title: the picture's alternative text. */
  title: string;
  tone?: number;
  /** Tells the browser how wide the picture is shown, so a phone gets a small file. */
  sizes?: string;
  priority?: boolean;
  /** Pills and the like, kept on top of the picture at the bottom left. */
  children?: ReactNode;
  className?: string;
  /** For a picture inside a link that already says the title: an empty alt, so a screen reader does not read it twice. */
  decorative?: boolean;
};

const DEFAULT_SIZES = "(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw";

/**
 * The one place a video's picture is drawn (spec 013). A fixed 16:9 box, so nothing moves while the picture loads or if it fails; a failed or
 * missing picture becomes the calm placeholder card in the same box. Never draws text of its own.
 */
export function Thumbnail({ thumbnail, title, tone = 0, sizes = DEFAULT_SIZES, priority = false, children, className = "", decorative = false }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = thumbnail.kind === "none" ? null : thumbnail.src;
  const failed = src !== null && failedSrc === src;

  return (
    <span className={`relative block aspect-video overflow-hidden rounded-md ${className}`}>
      {src && !failed ? (
        thumbnail.kind === "frame" ? (
          // eslint-disable-next-line @next/next/no-img-element -- the frame address redirects to Mux's own image CDN
          <img src={src} alt={decorative ? "" : title} loading={priority ? "eager" : "lazy"} decoding="async" onError={() => setFailedSrc(src)} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <Image src={src} alt={decorative ? "" : title} fill sizes={sizes} priority={priority} onError={() => setFailedSrc(src)} className="object-cover" />
        )
      ) : (
        <PlaceholderCard tone={tone} />
      )}
      {children ? <span className="absolute inset-0 flex flex-wrap items-end gap-1.5 p-2.5">{children}</span> : null}
    </span>
  );
}
