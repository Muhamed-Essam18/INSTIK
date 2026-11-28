import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hoursStore } from "@/lib/hours/store";
import { pathname } from "../../helpers/next-navigation";

vi.mock("next/navigation", () => import("../../helpers/next-navigation"));

const mocks = vi.hoisted(() => ({ getLearner: vi.fn(), getHoursByLanguage: vi.fn(), getDailyGoals: vi.fn() }));
vi.mock("@/lib/session", () => ({ getLearner: mocks.getLearner }));
vi.mock("@/lib/hours/queries", () => ({ getHoursByLanguage: mocks.getHoursByLanguage, getDailyGoals: mocks.getDailyGoals }));

import { GoalSlot } from "@/components/shell/GoalSlot";
import { HoursCardSlot } from "@/components/shell/HoursPillSlot";

beforeEach(() => {
  hoursStore.reset();
  pathname.value = "/learn/arabic-egyptian";
  for (const fn of Object.values(mocks)) fn.mockReset();
  mocks.getHoursByLanguage.mockResolvedValue({ arz: 3600 });
  mocks.getDailyGoals.mockResolvedValue({ timeZone: "UTC", today: "2026-11-27", goals: { arz: { minutesPerDay: 20, todaySeconds: 720 } } });
});
afterEach(cleanup);

describe("GoalSlot", () => {
  it("renders nothing for a signed-out visitor and reads no hours", async () => {
    mocks.getLearner.mockResolvedValue(null);
    expect(await GoalSlot({ defaultSlug: "arabic-egyptian", variant: "card" })).toBeNull();
    expect(await GoalSlot({ defaultSlug: "arabic-egyptian", variant: "strip" })).toBeNull();
    expect(mocks.getDailyGoals).not.toHaveBeenCalled();
  });

  it("renders the bar for a signed-in learner, in either layout", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u1" });
    for (const variant of ["card", "strip"] as const) {
      render(await GoalSlot({ defaultSlug: "arabic-egyptian", variant }));
      expect(screen.getByText("12 of 20 min")).toBeTruthy();
      cleanup();
    }
    expect(mocks.getDailyGoals).toHaveBeenCalledWith("u1");
  });

  it("reads only the signed-in learner's own goals", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u7" });
    await GoalSlot({ defaultSlug: "arabic-egyptian", variant: "card" });
    expect(mocks.getDailyGoals).toHaveBeenCalledWith("u7");
  });
});

describe("HoursCardSlot with the goal bar", () => {
  it("shows nothing at all for a signed-out visitor", async () => {
    mocks.getLearner.mockResolvedValue(null);
    expect(await HoursCardSlot({ defaultSlug: "arabic-egyptian" })).toBeNull();
    expect(mocks.getDailyGoals).not.toHaveBeenCalled();
  });

  it("puts the goal slot inside the card for a signed-in learner", async () => {
    mocks.getLearner.mockResolvedValue({ id: "u1" });
    const card = await HoursCardSlot({ defaultSlug: "arabic-egyptian" });
    expect(card).not.toBeNull();
    const props = (card as { props: { goal: unknown } }).props;
    expect(props.goal).toBeTruthy();
  });
});
