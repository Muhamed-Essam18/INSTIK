import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseSchedule, parseSubscription } from "@/lib/billing/schemas";
import { mapSubscription, planDisplay, scheduledPlanOf } from "@/lib/billing/status";
import { applyEvent, syncSubscription, type SyncDeps } from "@/lib/billing/sync";
import { eventFixture, scheduleFixture, subscriptionFixture } from "../../helpers/stripe-fixtures";

// FR-031: the in-app switch between monthly and yearly, at the end of the current period, with no proration (T074).

const schedule = (from: string, to: string | null, over = {}) => {
  const parsed = parseSchedule(scheduleFixture(from, to, over));
  if (!parsed.ok) throw new Error("fixture did not parse");
  return parsed.data;
};

describe("scheduledPlanOf", () => {
  it("is the other period when a later phase charges another price", () => {
    expect(scheduledPlanOf(schedule("price_m", "price_y"), "MONTHLY", "price_m")).toBe("YEARLY");
    expect(scheduledPlanOf(schedule("price_y", "price_m"), "YEARLY", "price_y")).toBe("MONTHLY");
  });
  it("is null with one phase, a released schedule, or a later phase on the same price", () => {
    expect(scheduledPlanOf(schedule("price_m", null), "MONTHLY", "price_m")).toBeNull();
    expect(scheduledPlanOf(schedule("price_m", "price_y", { status: "released" }), "MONTHLY", "price_m")).toBeNull();
    expect(scheduledPlanOf(schedule("price_m", "price_m"), "MONTHLY", "price_m")).toBeNull();
  });
  it("reads a price given as an object", () => {
    const parsed = parseSchedule(
      scheduleFixture("price_m", null, {
        phases: [
          { start_date: 1, items: [{ price: { id: "p" } }] },
          { start_date: 2, items: [{ price: { id: "q" } }] },
        ],
      }),
    );
    expect(parsed.ok && scheduledPlanOf(parsed.data, "MONTHLY", "p")).toBe("YEARLY");
  });
});

describe("mapSubscription and the schedule", () => {
  it("carries the schedule id and the current price, with no scheduled plan until sync reads the schedule", () => {
    const parsed = parseSubscription(subscriptionFixture({ schedule: "sub_sched_1" }));
    const mapped = parsed.ok ? mapSubscription(parsed.data) : null;
    expect(mapped).toMatchObject({ scheduleId: "sub_sched_1", priceId: "price_m", scheduledPlan: null });
  });
  it("has no schedule id when there is none", () => {
    const parsed = parseSubscription(subscriptionFixture());
    expect(parsed.ok && mapSubscription(parsed.data)?.scheduleId).toBeNull();
  });
});

describe("planDisplay", () => {
  const now = new Date("2026-03-01T12:00:00Z");
  const row = (over = {}) => ({
    status: "ACTIVE" as const,
    plan: "MONTHLY" as const,
    scheduledPlan: "YEARLY" as const,
    cancelAtPeriodEnd: false,
    currentPeriodEnd: new Date("2026-03-14T10:00:00Z"),
    ...over,
  });
  it("shows the scheduled plan while the plan is active", () => {
    expect(planDisplay(row(), now)).toMatchObject({ state: "active", scheduledPlan: "YEARLY", dateLabel: "14 March 2026" });
  });
  it("shows none when nothing is scheduled, or once the plan is ending or past due", () => {
    expect(planDisplay(row({ scheduledPlan: null }), now)).toMatchObject({ scheduledPlan: null });
    expect(planDisplay(row({ cancelAtPeriodEnd: true }), now)).toMatchObject({ state: "ending", scheduledPlan: null });
    expect(planDisplay(row({ status: "PAST_DUE" }), now)).toMatchObject({ state: "past-due", scheduledPlan: null });
  });
});

describe("sync reads the schedule", () => {
  const written: Array<{ scheduledPlan: unknown }> = [];
  const make = (sub: unknown, sched: unknown): SyncDeps => ({
    now: () => new Date("2025-11-02T00:00:00Z"),
    stripe: { retrieveSubscription: vi.fn(async () => sub), retrieveSchedule: vi.fn(async () => sched) },
    store: {
      findUserIdByCustomer: async () => "user-a",
      userExists: async () => true,
      linkCustomer: async () => undefined,
      getByUserId: async () => null,
      insert: async (_user, mapped) => {
        written.push({ scheduledPlan: mapped.scheduledPlan });
        return true;
      },
      replaceIf: async () => true,
    },
  });
  beforeEach(() => {
    written.length = 0;
  });

  it("stores the other period when a switch is scheduled", async () => {
    const deps = make(subscriptionFixture({ schedule: "sub_sched_1" }), scheduleFixture("price_m", "price_y"));
    await syncSubscription("sub_1", deps);
    expect(written).toEqual([{ scheduledPlan: "YEARLY" }]);
    expect(deps.stripe.retrieveSchedule).toHaveBeenCalledWith("sub_sched_1");
  });
  it("stores none when the schedule has only the current phase", async () => {
    await syncSubscription("sub_1", make(subscriptionFixture({ schedule: "sub_sched_1" }), scheduleFixture("price_m", null)));
    expect(written).toEqual([{ scheduledPlan: null }]);
  });
  it("does not ask for a schedule when the subscription has none", async () => {
    const deps = make(subscriptionFixture(), null);
    await syncSubscription("sub_1", deps);
    expect(deps.stripe.retrieveSchedule).not.toHaveBeenCalled();
    expect(written).toEqual([{ scheduledPlan: null }]);
  });
  it("syncs on schedule events, including a released one that names its subscription as released_subscription", async () => {
    const deps = make(subscriptionFixture(), null);
    await applyEvent(eventFixture("subscription_schedule.updated", { id: "sub_sched_1", subscription: "sub_1" }), deps);
    await applyEvent(
      eventFixture("subscription_schedule.released", { id: "sub_sched_1", subscription: null, released_subscription: "sub_1" }, "evt_2"),
      deps,
    );
    expect(deps.stripe.retrieveSubscription).toHaveBeenCalledTimes(2);
    expect(deps.stripe.retrieveSubscription).toHaveBeenCalledWith("sub_1");
  });
});
