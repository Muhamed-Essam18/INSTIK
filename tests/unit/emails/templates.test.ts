import { describe, expect, it, vi } from "vitest";
import { buildPaymentFailedEmail, buildSubscriptionEndedEmail, buildSubscriptionStartedEmail } from "@/emails/billing";
import { escapeHtml } from "@/emails/layout";
import { sendEmail, senderAllowed, senderAddress } from "@/emails/send";
import { buildSignInEmail } from "@/emails/signin";
import { notifyBilling, type NotifyDeps } from "@/lib/billing/notify";

const common = { companyAddress: "Instik Sp. z o.o., Warsaw", privacyUrl: "https://instik.online/privacy", settingsUrl: "https://instik.online/settings", libraryUrl: "https://instik.online/learn/arabic-egyptian" };

describe("sign-in email (FR-016)", () => {
  const mail = buildSignInEmail({ url: "https://instik.online/api/auth/callback/resend?token=abc", lifetimeMinutes: 60, companyAddress: common.companyAddress, privacyUrl: common.privacyUrl });

  it("has the brand header, the link, the expiry line, the ignore line and a plain-text part", () => {
    expect(mail.subject).toBe("Your sign-in link for Instik");
    expect(mail.html).toContain("instik");
    expect(mail.html).toContain("Here&#39;s your sign-in link");
    expect(mail.html).toContain("The link works once and expires in 1 hour.");
    expect(mail.html).toContain("Didn&#39;t ask for this? You can ignore this email.");
    expect(mail.html).toContain("https://instik.online/privacy");
    expect(mail.text).toContain("https://instik.online/api/auth/callback/resend?token=abc");
    expect(mail.text).toContain("You can ignore this email");
  });

  it("escapes everything that is put into the page", () => {
    const evil = buildSignInEmail({ url: 'https://x.test/?a="><script>alert(1)</script>', lifetimeMinutes: 90, companyAddress: "<b>Co</b>", privacyUrl: "https://x.test/p" });
    expect(evil.html).not.toContain("<script>");
    expect(evil.html).not.toContain("<b>Co</b>");
    expect(evil.html).toContain("90 minutes");
  });

  it("escapes the five special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("billing emails", () => {
  it("none holds card data, an invoice number or an amount owed (Stripe sends the receipt)", () => {
    const all = [buildSubscriptionStartedEmail({ ...common, planLabel: "Full access, monthly" }), buildPaymentFailedEmail(common), buildSubscriptionEndedEmail(common)];
    for (const mail of all) {
      const body = `${mail.subject} ${mail.html} ${mail.text}`;
      expect(body).not.toMatch(/\b(\d{4} ?){3}\d{1,4}\b|card number|CVC|last4|invoice (no|number)|amount (due|owed)|in_[A-Za-z0-9]{8,}/i);
    }
    expect(all[0].text).toContain("Your receipt from Stripe arrives in a separate email");
  });

  it("each says what happened and where to go", () => {
    expect(buildPaymentFailedEmail(common).html).toContain("Update payment details");
    expect(buildPaymentFailedEmail(common).text).toContain("https://instik.online/settings");
    expect(buildSubscriptionEndedEmail(common).text).toContain("Your hours, rhythm and progress stay with you");
    expect(buildSubscriptionStartedEmail({ ...common, planLabel: "Full access, monthly" }).html).toContain("Keep watching");
  });
});

describe("the sender", () => {
  it("is refused unless it is an instik.online address in production, and any sender is fine elsewhere", () => {
    expect(senderAllowed("Instik <hello@instik.online>", true)).toBe(true);
    expect(senderAllowed("hello@instik.online", true)).toBe(true);
    expect(senderAllowed("Instik <hello@gmail.com>", true)).toBe(false);
    expect(senderAllowed("onboarding@resend.dev", true)).toBe(false);
    expect(senderAllowed("onboarding@resend.dev", false)).toBe(true);
    expect(senderAddress("Instik <Hello@Instik.Online>")).toBe("hello@instik.online");
  });

  it("does not call Resend with a refused sender, and records a failure with no address", async () => {
    const fetcher = vi.fn();
    const record = vi.fn(async () => {});
    await expect(sendEmail("signin", { to: "a@b.co", subject: "s", html: "h", text: "t" }, { apiKey: "k", from: "a@gmail.com", production: true, fetch: fetcher as never, record })).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith("signin", false);
  });

  it("records the kind and the outcome only", async () => {
    const record = vi.fn(async () => {});
    const ok = vi.fn(async () => ({ ok: true }) as Response);
    await sendEmail("signin", { to: "a@b.co", subject: "s", html: "h", text: "t" }, { apiKey: "k", from: "Instik <hello@instik.online>", production: true, fetch: ok as never, record });
    expect(record).toHaveBeenCalledWith("signin", true);
    expect(JSON.stringify(record.mock.calls as unknown[])).not.toContain("a@b.co");
    const bad = vi.fn(async () => ({ ok: false, status: 500 }) as Response);
    await expect(sendEmail("billing-ended", { to: "a@b.co", subject: "s", html: "h", text: "t" }, { apiKey: "k", from: "hello@instik.online", production: true, fetch: bad as never, record })).rejects.toThrow("Resend responded 500");
    expect(record).toHaveBeenLastCalledWith("billing-ended", false);
  });
});

describe("billing notifications from Stripe events", () => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const send = vi.fn(async (_kind: string, _message: unknown) => {});
  const deps = (over: Partial<NotifyDeps> = {}): NotifyDeps => ({ ...common, planLabel: async () => "Full access", emailForCustomer: async () => "lea@x.com", send, ...over });
  const checkout = { type: "checkout.session.completed", data: { object: { mode: "subscription", subscription: "sub_1", customer_details: { email: "lea@x.com" } } } };

  it("sends one email per kind, only the first time", async () => {
    send.mockClear();
    expect(await notifyBilling(checkout, true, deps())).toBe("sent");
    expect(await notifyBilling({ type: "invoice.payment_failed", data: { object: { customer_email: "lea@x.com" } } }, true, deps())).toBe("sent");
    expect(await notifyBilling({ type: "customer.subscription.deleted", data: { object: { customer: "cus_1" } } }, true, deps())).toBe("sent");
    expect(send.mock.calls.map((c) => c[0])).toEqual(["billing-started", "billing-payment-failed", "billing-ended"]);
    send.mockClear();
    expect(await notifyBilling(checkout, false, deps())).toBe("skipped");
    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing for a one-time payment, an unknown type, or an account with no address (deleted)", async () => {
    send.mockClear();
    expect(await notifyBilling({ type: "checkout.session.completed", data: { object: { mode: "payment" } } }, true, deps())).toBe("skipped");
    expect(await notifyBilling({ type: "customer.updated", data: { object: {} } }, true, deps())).toBe("skipped");
    expect(await notifyBilling({ type: "customer.subscription.deleted", data: { object: { customer: "cus_gone" } } }, true, deps({ emailForCustomer: async () => null }))).toBe("skipped");
    expect(send).not.toHaveBeenCalled();
  });

  it("never throws when sending fails", async () => {
    expect(await notifyBilling(checkout, true, deps({ send: async () => { throw new Error("resend down"); } }))).toBe("failed");
  });
});
