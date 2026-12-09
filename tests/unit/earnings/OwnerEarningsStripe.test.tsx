import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeRefusal, NO_STRIPE_SUBSCRIPTIONS_YET, OTHER_MODE_FIGURES, refreshCooldown, refreshRefusal, REFRESHED, REFRESHED_NO_CHANGE, switchRefusal, SWITCH_CONFIRM, type RefreshRefusal, type SwitchRefusal } from "@/lib/earnings/messages";
import { creatorViews, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// The Stripe parts of the owner's Earnings page (spec 016): source, mode, last fetched, refresh, the payment list, switching, closed months.
// Real service and real fixtures; only the Server Actions are mocked.

const mocks = vi.hoisted(() => ({
  service: undefined as unknown,
  refresh: vi.fn(),
  push: vi.fn(),
  refreshRevenue: vi.fn(),
  switchRevenueSource: vi.fn(),
  saveRevenue: vi.fn(),
  closeMonth: vi.fn(),
  markPaid: vi.fn(),
  reversePayout: vi.fn(),
  addAdjustment: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/session", () => ({ requireOwner: async () => owner }));
vi.mock("@/lib/earnings/instance", () => ({ earningsService: () => mocks.service }));
vi.mock("@/lib/earnings/actions", () => ({
  refreshRevenue: mocks.refreshRevenue,
  switchRevenueSource: mocks.switchRevenueSource,
  saveRevenue: mocks.saveRevenue,
  closeMonth: mocks.closeMonth,
  markPaid: mocks.markPaid,
  reversePayout: mocks.reversePayout,
  addAdjustment: mocks.addAdjustment,
}));

import { OwnerEarningsScreen } from "@/components/screens/OwnerEarningsScreen";

const month = "2026-11";
const a: PaymentOptions = { id: "a", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const views = { [month]: [creatorViews("ann", 3, 1, "Ann")] };

async function show(setup: Parameters<typeof setupEarnings>[0], scenario = new Scenario().payment(a), opts: { fetched?: boolean; linesPage?: number } = {}) {
  const { gateway } = gatewayFor(scenario);
  const t = setupEarnings({ gateway, mode: "TEST", views, ...setup });
  if (opts.fetched !== false) await t.service.refreshRevenue(owner, month);
  mocks.service = t.service;
  render(await OwnerEarningsScreen({ month, linesPage: opts.linesPage }));
  return t;
}

beforeEach(() => {
  for (const m of [mocks.refresh, mocks.push, mocks.refreshRevenue, mocks.switchRevenueSource, mocks.saveRevenue, mocks.closeMonth, mocks.markPaid, mocks.reversePayout, mocks.addAdjustment]) m.mockReset();
});
afterEach(cleanup);

describe("a month filled from Stripe", () => {
  it("shows the source, the test-mode notice and when it was last fetched in Warsaw time", async () => {
    await show({});
    const panel = within(screen.getByRole("region", { name: /Stripe figures for this month/ }));
    expect(panel.getByText("From Stripe")).toBeTruthy();
    expect(panel.getByText("Test mode, not real money.")).toBeTruthy();
    expect(panel.getByText("Last fetched 3 Dec 2026, 11:00 (Warsaw time).")).toBeTruthy(); // 10:00 UTC is 11:00 in Warsaw in December
    const statement = within(screen.getByRole("region", { name: /November 2026/ }));
    expect(statement.getByText("From Stripe")).toBeTruthy();
    expect(statement.getByText("Test mode")).toBeTruthy();
    expect(statement.getByText("VAT collected, less VAT refunded")).toBeTruthy();
  });

  it("has no hand-entry form for a Stripe month, and offers to switch instead", async () => {
    await show({});
    expect(screen.queryByRole("form", { name: /Revenue for this month/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Enter by hand instead" })).toBeTruthy();
  });

  it("a month with no figures yet offers both: fetch from Stripe, and a clearly marked hand-entry form", async () => {
    await show({}, new Scenario(), { fetched: false });
    const panel = within(screen.getByRole("region", { name: /Stripe figures for this month/ }));
    expect(panel.getByText("These figures haven't been fetched from Stripe yet.")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Fetch from Stripe" })).toBeTruthy();
    const form = within(screen.getByRole("form", { name: /Revenue for this month/ }));
    expect(form.getByText("Entered by hand")).toBeTruthy();
    expect(form.getByText(/Use this instead of Stripe/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enter by hand instead" })).toBeNull(); // nothing to switch yet
  });

  it("a month with only hand figures says Entered by hand and offers Use Stripe instead", async () => {
    const t = setupEarnings({ gateway: gatewayFor(new Scenario()).gateway, mode: "TEST", views });
    await t.service.saveRevenue(owner, { month, figures: { grossCents: 1000, vatCents: 100, feesCents: 10, refundsCents: 0 }, expectedVersion: 0 });
    mocks.service = t.service;
    render(await OwnerEarningsScreen({ month }));
    expect(within(screen.getByRole("region", { name: /November 2026/ })).getByText("Entered by hand")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use Stripe instead" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Stripe figures for this month/ })).toBeNull();
  });

  it("says Stripe probably has nothing for a month before our first subscription", async () => {
    await show({ firstSubscriptionAt: "2026-12-01T00:00:00Z" }, new Scenario(), { fetched: false });
    expect(screen.getByText(NO_STRIPE_SUBSCRIPTIONS_YET)).toBeTruthy();
  });

  it("figures stored from the other mode are not shown, and the panel says to refresh", async () => {
    const t = setupEarnings({ gateway: gatewayFor(new Scenario().payment(a)).gateway, mode: "LIVE", views, revenue: { [month]: { source: "GATEWAY", mode: "TEST", fetchedAt: new Date("2026-11-30T10:00:00Z"), version: 0 } } });
    mocks.service = t.service;
    render(await OwnerEarningsScreen({ month }));
    expect(screen.getByText(OTHER_MODE_FIGURES)).toBeTruthy();
    expect(screen.queryByRole("form", { name: /Revenue for this month/ })).toBeNull();
    expect(screen.getByText("Live")).toBeTruthy();
  });

  it("a site with no Stripe key shows only the hand-entry form, as before", async () => {
    const t = setupEarnings({ views });
    mocks.service = t.service;
    render(await OwnerEarningsScreen({ month }));
    expect(screen.queryByRole("region", { name: /Stripe figures for this month/ })).toBeNull();
    expect(screen.getByRole("form", { name: /Revenue for this month/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Stripe/ })).toBeNull();
  });
});

describe("refreshing", () => {
  it("calls the action for this month, shows what happened and refreshes the page", async () => {
    mocks.refreshRevenue.mockResolvedValue({ ok: true, changed: true });
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Stripe" }));
    await waitFor(() => expect(screen.getByText(REFRESHED)).toBeTruthy());
    expect(mocks.refreshRevenue).toHaveBeenCalledWith({ month });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it("says when nothing changed, and shows a calm message (never Stripe's own text) when it did not go through", async () => {
    mocks.refreshRevenue.mockResolvedValueOnce({ ok: true, changed: false }).mockResolvedValueOnce({ ok: false, message: refreshCooldown(20) });
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Stripe" }));
    await waitFor(() => expect(screen.getByText(REFRESHED_NO_CHANGE)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Stripe" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Refreshed a moment ago. Please try again in 20 seconds."));
  });

  it("keeps the old figures on the page and is marked busy while it works", async () => {
    let finish: (v: unknown) => void = () => undefined;
    mocks.refreshRevenue.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Stripe" }));
    const busy = await screen.findByRole("button", { name: "Fetching from Stripe…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(within(screen.getByRole("region", { name: /November 2026/ })).getByText("€4.00")).toBeTruthy(); // the old figure stays
    finish({ ok: true, changed: false });
    await waitFor(() => expect(screen.getByText(REFRESHED_NO_CHANGE)).toBeTruthy());
  });

  it("a thrown error gives a plain message", async () => {
    mocks.refreshRevenue.mockRejectedValue(new Error("boom: sk_test_secret"));
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Refresh from Stripe" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("That didn't go through. Please try again."));
    expect(document.body.textContent).not.toContain("sk_test_secret");
  });
});

describe("switching the source", () => {
  it("asks first, says what will no longer be used, and only then calls the action", async () => {
    mocks.switchRevenueSource.mockResolvedValue({ ok: true });
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Enter by hand instead" }));
    expect(mocks.switchRevenueSource).not.toHaveBeenCalled();
    expect(screen.getByText(SWITCH_CONFIRM("November 2026", "MANUAL"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch to hand entry" }));
    await waitFor(() => expect(mocks.switchRevenueSource).toHaveBeenCalledWith({ month, to: "MANUAL", confirm: true }));
  });

  it("Cancel changes nothing", async () => {
    await show({});
    fireEvent.click(screen.getByRole("button", { name: "Enter by hand instead" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.switchRevenueSource).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Enter by hand instead" })).toBeTruthy();
  });
});

describe("the payments behind the figures", () => {
  it("lists date, kind, amounts and a Stripe reference in a labelled table, with a visible last page", async () => {
    await show({});
    const table = screen.getByRole("table", { name: /Stripe payments and refunds/ });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Date (Warsaw)", "Kind", "Amount", "VAT", "Fee", "Counted?", "Stripe reference"]);
    const row = within(table).getAllByRole("row")[1];
    expect(within(row).getByText("Payment")).toBeTruthy();
    expect(within(row).getByText("Counted")).toBeTruthy();
    expect(within(row).getByText("ch_a")).toBeTruthy();
    expect(screen.getByText("That's the last page.")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Pages of payments" })).toBeTruthy();
  });

  it("pages 50 at a time with Previous and Next links, and no infinite scroll", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 70; i += 1) scenario.payment({ id: `p${i}`, at: `2026-11-${String((i % 27) + 1).padStart(2, "0")}T10:00:00Z`, amount: 400, fee: 38, tax: 75 });
    await show({}, scenario, { linesPage: 1 });
    expect(within(screen.getByRole("table", { name: /Stripe payments and refunds/ })).getAllByRole("row")).toHaveLength(51); // header + 50
    expect(screen.getByRole("link", { name: "Next" }).getAttribute("href")).toBe("/owner/earnings?month=2026-11&lines=2");
    expect(screen.queryByRole("link", { name: "Previous" })).toBeNull();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
  });

  it("shows no customer name or email anywhere on the page", async () => {
    await show({});
    expect(document.body.textContent).not.toMatch(/cus_|@/);
  });
});

describe("a closed month", () => {
  it("says it came from Stripe, when it was fetched, keeps the Test mode marker, and offers no refresh, switch or edit", async () => {
    const t = await show({});
    cleanup();
    await t.service.closeMonth(owner, month);
    mocks.service = t.service;
    render(await OwnerEarningsScreen({ month }));
    const statement = within(screen.getByRole("region", { name: /November 2026/ }));
    expect(statement.getByText("Final")).toBeTruthy();
    expect(statement.getByText("From Stripe")).toBeTruthy();
    expect(statement.getByText("Test mode")).toBeTruthy();
    expect(screen.getByText(/from Stripe as fetched on 3 Dec 2026, 11:00 \(Warsaw time\)/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Refresh from Stripe|Fetch from Stripe|Enter by hand instead|Use Stripe instead/ })).toBeNull();
    expect(screen.queryByRole("form", { name: /Revenue for this month/ })).toBeNull();
  });
});

describe("closing a Stripe month with unresolved payments", () => {
  it("explains why it cannot be closed yet, beside the disabled button", async () => {
    await show({}, new Scenario().payment(a).payment({ id: "usd", at: "2026-11-06T10:00:00Z", amount: 900, fee: 40, currency: "usd" }));
    const close = screen.getByRole("button", { name: /Close November 2026/ }) as HTMLButtonElement;
    expect(close.disabled).toBe(true);
    expect(screen.getAllByText(/can't be closed yet/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1 payment is in another currency and wasn't counted/)).toBeTruthy();
  });
});

describe("the new words and controls", () => {
  const refusals: RefreshRefusal[] = ["month", "future", "closed", "unavailable", "manual", "unreachable", "rate-limited", "auth", "unexpected-shape", "wrong-mode", "too-large"];
  const switches: SwitchRefusal[] = ["month", "future", "closed", "same-source", "no-figures", "unavailable"];
  const copy = [
    ...refusals.map(refreshRefusal),
    ...switches.map(switchRefusal),
    refreshCooldown(1),
    refreshCooldown(20),
    closeRefusal("skipped-lines"),
    closeRefusal("wrong-mode"),
    SWITCH_CONFIRM("November 2026", "MANUAL"),
    SWITCH_CONFIRM("November 2026", "GATEWAY"),
    OTHER_MODE_FIGURES,
    NO_STRIPE_SUBSCRIPTIONS_YET,
    REFRESHED,
    REFRESHED_NO_CHANGE,
  ];

  it("are short, calm sentences that never alarm or shame", () => {
    for (const text of copy) {
      expect(text.length, text).toBeLessThan(260);
      expect(text, text).not.toMatch(/failed|error|invalid|\bwrong\b|you must|forbidden|denied|illegal|violation|streak|overdue|lost/i);
    }
  });

  it("say what to do next when Stripe cannot be used", () => {
    expect(refreshRefusal("unreachable")).toMatch(/enter them by hand/);
    expect(refreshRefusal("too-large")).toMatch(/enter the figures by hand/);
    expect(refreshRefusal("unavailable")).toMatch(/enter the figures by hand/);
    expect(refreshRefusal("auth")).toMatch(/check the key/);
    expect(closeRefusal("skipped-lines")).toMatch(/switch the month/);
    expect(refreshCooldown(1)).toBe("Refreshed a moment ago. Please try again in 1 second.");
  });

  it("the new components have 44px targets, labelled regions, no raw colours and no infinite scroll", () => {
    for (const file of ["StripeRevenuePanel", "SourceSwitchButton", "RevenueLines"]) {
      const text = readFileSync(`src/components/owner/${file}.tsx`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(text, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
      expect(text, file).not.toMatch(/IntersectionObserver|infinite|load more|show more/i);
      if (file !== "RevenueLines") expect(text, file).toMatch(/min-h-11/);
    }
    expect(readFileSync("src/components/owner/RevenueLines.tsx", "utf8")).toMatch(/min-h-11/);
    expect(readFileSync("src/components/owner/RevenueLines.tsx", "utf8")).toMatch(/<caption/);
  });

  it("never name a secret or show Stripe's own error text: fetch errors are fixed sentences", () => {
    const source = readFileSync("src/lib/earnings/stripe-fetch.ts", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(source).not.toMatch(/console\.|logger|\.message/);
    expect(source).not.toMatch(/STRIPE_SECRET_KEY|process\.env/);
  });
});
