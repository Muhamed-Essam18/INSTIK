import "server-only";
import { del } from "@vercel/blob";
import { env } from "@/lib/env";
import { stripe } from "@/lib/billing/stripe";
import { muxGateway } from "@/lib/mux/gateway";
import type { PrivacyGateways } from "./service";

/** Stripe and Mux behind the small interface the privacy service uses. There is deliberately no way to delete a Stripe customer here. */
export const liveGateways: PrivacyGateways = {
  async cancelSubscription(id) {
    try {
      await stripe().subscriptions.cancel(id);
    } catch (error) {
      // A subscription that no longer exists (or is already cancelled) is what we wanted.
      const code = (error as { code?: string }).code;
      if (code === "resource_missing") return;
      throw error;
    }
  },
  async deleteVideoAsset(assetId) {
    const host = muxGateway();
    if (!host) throw new Error("Mux is not configured");
    await host.deleteAsset(assetId);
  },
  async deleteBlob(url) {
    const token = env().BLOB_READ_WRITE_TOKEN;
    if (!token) throw new Error("Image storage is not configured");
    await del(url, { token });
  },
};
