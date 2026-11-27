import "server-only";
import { blobThumbnailFiles } from "./file-store";
import { createThumbnailService } from "./service";
import { prismaThumbnailStore } from "./store";

/** The thumbnail service wired to the database and the image storage. Built per call so nothing reads the environment at import time. */
export const thumbnailService = () => createThumbnailService({ store: prismaThumbnailStore, files: blobThumbnailFiles() });
