import "server-only";
import { del, put } from "@vercel/blob";
import { env } from "@/lib/env";
import { randomUUID } from "node:crypto";
import type { ThumbnailFiles } from "./service";

// Thumbnail images live in the same public Vercel Blob store as host photos (research R4), under video-thumbnails/<video id>/ with a random name,
// so nothing the creator typed is in the address and a new image never replaces an old one in place. The token is optional: without it the upload
// controls say "not set up" and the automatic frame still works.

export const thumbnailFilesEnabled = (): boolean => Boolean(env().BLOB_READ_WRITE_TOKEN);

export function blobThumbnailFiles(): ThumbnailFiles | null {
  const token = env().BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  return {
    async put({ videoId, bytes, ext, contentType }) {
      const blob = await put(`video-thumbnails/${videoId}/${randomUUID()}.${ext}`, Buffer.from(bytes), {
        access: "public",
        contentType,
        token,
        addRandomSuffix: false,
      });
      return blob.url;
    },
    async remove(url) {
      await del(url, { token });
    },
  };
}
