import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { createRateLimiter } from "./limiter";
import { prismaRateStore } from "./store";
import type { RateAction } from "./rules";

const limiter = createRateLimiter(prismaRateStore);

/** Keys are salted hashes (same salt as the sign-in throttle), never an email or address. */
export const rateKey = (kind: "visitor" | "user", id: string) =>
  `${kind}:${createHash("sha256").update(`${env().IP_HASH_SALT}:${id}`).digest("hex")}`;

export const checkAndRecord = (action: RateAction, key: string) => limiter(action, key);

/** A plain message for the visitor, no technical detail. */
export const tooManyMessage = (retryAfterSeconds: number) =>
  retryAfterSeconds > 90
    ? `That's a lot at once. Try again in about ${Math.ceil(retryAfterSeconds / 60)} minutes.`
    : "That's a lot at once. Try again in a minute.";
