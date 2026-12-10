import "server-only";
import { createHealthService } from "./service";
import { lastEmailSent, lastWebhookSeen, pingDatabase } from "./store";

export const healthService = () => createHealthService({ env: process.env, pingDatabase, lastWebhookSeen, lastEmailSent });
