import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanSection } from "@/components/billing/PlanSection";

afterEach(cleanup);

const now = new Date("2026-03-01T12:00:00Z");
const base = {
  status: "ACTIVE" as const,
  plan: "MONTHLY" as "MONTHLY" | "YEARLY",
  scheduledPlan: null as "MONTHLY" | "YEARLY" | null,
  cancelAtPeriodEnd: false,
  currentPeriodEnd: new Date("2026-03-14T10:00:00Z"),
};
const changePlan = vi.fn(async () => undefined);
const show = (over: Partial<typeof base> = {}, props: { billingOn?: boolean; canSwitchPlan?: boolean; withAction?: boolean } = {}) =>
  render(
    <PlanSection
      subscription={{ ...base, ...over }}
      billingOn={props.billingOn ?? true}
      canSwitchPlan={props.canSwitchPlan ?? true}
      changePlan={props.withAction === false ? undefined : changePlan}
      now={now}
    />,
  );

describe("the in-app plan switch (T074)", () => {
  it("offers a switch to the other period, with its price, as a button in a form", () => {
    show();
    const button = screen.getByRole("button", { name: "Switch to yearly (€40.80 per year)" });
    expect(button.getAttribute("name")).toBe("intent");
    expect(button.getAttribute("value")).toBe("switch");
    expect(button.closest("form")?.querySelector('input[name="period"]')?.getAttribute("value")).toBe("yearly");
  });

  it("offers yearly learners a switch to monthly", () => {
    show({ plan: "YEARLY" });
    expect(screen.getByRole("button", { name: "Switch to monthly (€4.00 per month)" })).toBeTruthy();
  });

  it("says when a switch is scheduled and offers to undo it, instead of the switch", () => {
    show({ scheduledPlan: "YEARLY" });
    expect(screen.getByText("Switching to yearly on 14 March 2026.")).toBeTruthy();
    const undo = screen.getByRole("button", { name: "Keep my monthly plan" });
    expect(undo.getAttribute("value")).toBe("undo");
    expect(screen.queryByRole("button", { name: /^Switch to/ })).toBeNull();
  });

  it("is not offered while the plan is ending, past due, or when the switch is off, billing is off or no action is given", () => {
    show({ cancelAtPeriodEnd: true });
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    show({ status: "PAST_DUE" as never, currentPeriodEnd: new Date("2026-03-02T00:00:00Z") });
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    show({}, { canSwitchPlan: false });
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    show({}, { billingOn: false });
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    show({}, { withAction: false });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("has no dialog and no urgency", () => {
    show({ scheduledPlan: "YEARLY" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.textContent).not.toMatch(/hurry|last chance|only \d+ days|countdown/i);
  });
});
