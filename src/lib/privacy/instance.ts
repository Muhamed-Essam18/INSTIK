import "server-only";
import { env } from "@/lib/env";
import { safeLog } from "@/lib/log";
import { parseOwnerEmails } from "@/lib/roles/rules";
import { liveGateways } from "./gateways";
import { createPrivacyService } from "./service";
import { prismaPrivacyStore } from "./store";

export const privacyService = () =>
  createPrivacyService({
    store: prismaPrivacyStore,
    gateways: liveGateways,
    isOwnerEmail: (email) => parseOwnerEmails(env().OWNER_EMAILS).includes(email.trim().toLowerCase()),
    log: (event) => safeLog(event),
  });
