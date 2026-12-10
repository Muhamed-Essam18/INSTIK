import "server-only";
import { emailCommon, send } from "@/emails/instance";
import { siteUrl } from "@/lib/site";
import { libraryPath, settingsPath } from "@/lib/routes";
import { defaultLanguage } from "@/lib/languages";
import { periodLabel, priceLabel } from "./plans";
import { emailForCustomer, planOfSubscription } from "./store";
import { notifyBilling } from "./notify";

/** The billing emails with the real store, sender and settings. Best effort: the caller never waits on a failure. */
export function notifyBillingEmail(event: unknown, firstTime: boolean) {
  return notifyBilling(event, firstTime, {
    ...emailCommon(),
    settingsUrl: `${siteUrl()}${settingsPath()}`,
    libraryUrl: `${siteUrl()}${libraryPath(defaultLanguage.slug)}`,
    emailForCustomer,
    send,
    async planLabel(subscriptionId) {
      const plan = subscriptionId ? await planOfSubscription(subscriptionId) : null;
      if (!plan) return "Full access";
      const period = plan === "YEARLY" ? "yearly" : "monthly";
      return `Full access, ${period}, ${priceLabel(period)} ${periodLabel(period)} incl. VAT`;
    },
  });
}
