import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getFresh: vi.fn(),
  subscriptionsRetrieve: vi.fn(),
  pricesList: vi.fn(),
  schedulesCreate: vi.fn(),
  schedulesRetrieve: vi.fn(),
  schedulesUpdate: vi.fn(),
  schedulesRelease: vi.fn(),
  syncNow: vi.fn(),
}));

vi.mock("@/lib/billing/stripe", () => ({
  siteOrigin: () => "https://instik.example",
  stripe: () => ({
    subscriptions: { retrieve: mocks.subscriptionsRetrieve },
    prices: { list: mocks.pricesList },
    subscriptionSchedules: {
      create: mocks.schedulesCreate,
      retrieve: mocks.schedulesRetrieve,
      update: mocks.schedulesUpdate,
      release: mocks.schedulesRelease,
    },
  }),
}));
vi.mock("@/lib/db", () => ({ db: () => ({}) }));
vi.mock("@/lib/billing/subscription", () => ({ getFreshSubscription: mocks.getFresh }));
vi.mock("@/lib/billing/deps", () => ({ syncNow: mocks.syncNow }));

import { scheduleSwitch, undoSwitch } from "@/lib/billing/checkout";

const learner = { id: "u1" };
const row = (over = {}) => ({ status: "ACTIVE", plan: "MONTHLY", cancelAtPeriodEnd: false, stripeSubscriptionId: "sub_1", ...over });
const monthlySub = (schedule: unknown = null) => ({ id: "sub_1", schedule, items: { data: [{ price: { id: "price_m" } }] } });

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.getFresh.mockResolvedValue(row());
  mocks.subscriptionsRetrieve.mockResolvedValue(monthlySub());
  mocks.pricesList.mockResolvedValue({ data: [{ id: "price_y" }] });
  mocks.schedulesCreate.mockResolvedValue({ id: "sub_sched_1" });
  mocks.schedulesRetrieve.mockResolvedValue({ id: "sub_sched_1", current_phase: { start_date: 100, end_date: 200 } });
  mocks.syncNow.mockResolvedValue({ outcome: "applied" });
});

describe("scheduleSwitch", () => {
  it("schedules the other period for the end of the current one, with no proration, then syncs", async () => {
    expect(await scheduleSwitch(learner, "yearly")).toBe("scheduled");
    expect(mocks.pricesList).toHaveBeenCalledWith(expect.objectContaining({ lookup_keys: ["instik_full_yearly_eur_4080"] }));
    expect(mocks.schedulesCreate).toHaveBeenCalledWith({ from_subscription: "sub_1" });
    const [id, params] = mocks.schedulesUpdate.mock.calls[0];
    expect(id).toBe("sub_sched_1");
    expect(params).toMatchObject({ end_behavior: "release", proration_behavior: "none" });
    expect(params.phases).toHaveLength(2);
    expect(params.phases[0]).toMatchObject({
      items: [{ price: "price_m", quantity: 1 }],
      start_date: 100,
      end_date: 200,
      proration_behavior: "none",
    });
    expect(params.phases[1]).toMatchObject({
      items: [{ price: "price_y", quantity: 1 }],
      duration: { interval: "year", interval_count: 1 },
      proration_behavior: "none",
      automatic_tax: { enabled: true },
    });
    expect(mocks.syncNow).toHaveBeenCalledWith("sub_1");
  });

  it("reuses a schedule the subscription already has", async () => {
    mocks.subscriptionsRetrieve.mockResolvedValue(monthlySub("sub_sched_9"));
    mocks.schedulesRetrieve.mockResolvedValue({ id: "sub_sched_9", current_phase: { start_date: 1, end_date: 2 } });
    await scheduleSwitch(learner, "yearly");
    expect(mocks.schedulesCreate).not.toHaveBeenCalled();
    expect(mocks.schedulesUpdate.mock.calls[0][0]).toBe("sub_sched_9");
  });

  it("switches a yearly plan to monthly with a one-month phase", async () => {
    mocks.getFresh.mockResolvedValue(row({ plan: "YEARLY" }));
    mocks.subscriptionsRetrieve.mockResolvedValue({ id: "sub_1", schedule: null, items: { data: [{ price: { id: "price_y" } }] } });
    mocks.pricesList.mockResolvedValue({ data: [{ id: "price_m" }] });
    await scheduleSwitch(learner, "monthly");
    expect(mocks.schedulesUpdate.mock.calls[0][1].phases[1].duration).toEqual({ interval: "month", interval_count: 1 });
  });

  it("does nothing without an active, not-ending subscription", async () => {
    mocks.getFresh.mockResolvedValue(null);
    expect(await scheduleSwitch(learner, "yearly")).toBe("nothing-to-do");
    mocks.getFresh.mockResolvedValue(row({ cancelAtPeriodEnd: true }));
    expect(await scheduleSwitch(learner, "yearly")).toBe("nothing-to-do");
    mocks.getFresh.mockResolvedValue(row({ status: "PAST_DUE" }));
    expect(await scheduleSwitch(learner, "yearly")).toBe("nothing-to-do");
    expect(mocks.schedulesUpdate).not.toHaveBeenCalled();
  });

  it("treats choosing the period you are already on as undoing the switch", async () => {
    mocks.subscriptionsRetrieve.mockResolvedValue(monthlySub("sub_sched_1"));
    expect(await scheduleSwitch(learner, "monthly")).toBe("undone");
    expect(mocks.schedulesRelease).toHaveBeenCalledWith("sub_sched_1");
    expect(mocks.schedulesUpdate).not.toHaveBeenCalled();
  });
});

describe("undoSwitch", () => {
  it("releases the schedule so the subscription carries on as it is, then syncs", async () => {
    mocks.subscriptionsRetrieve.mockResolvedValue({ id: "sub_1", schedule: { id: "sub_sched_1" }, items: { data: [] } });
    expect(await undoSwitch(learner)).toBe("undone");
    expect(mocks.schedulesRelease).toHaveBeenCalledWith("sub_sched_1");
    expect(mocks.syncNow).toHaveBeenCalledWith("sub_1");
  });
  it("does nothing when there is no schedule or no subscription", async () => {
    expect(await undoSwitch(learner)).toBe("nothing-to-do");
    mocks.getFresh.mockResolvedValue(null);
    expect(await undoSwitch(learner)).toBe("nothing-to-do");
    expect(mocks.schedulesRelease).not.toHaveBeenCalled();
  });
});
