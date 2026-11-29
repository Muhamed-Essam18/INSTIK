import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DailyGoalBar } from "@/components/shell/DailyGoalBar";
import { hoursStore } from "@/lib/hours/store";
import { pathname } from "../../helpers/next-navigation";

vi.mock("next/navigation", () => import("../../helpers/next-navigation"));

const languages = [{ slug: "arabic-egyptian", code: "arz" }];
const goals = { arz: { minutesPerDay: 20, todaySeconds: 900 } };

const bar = (today: string, timeZone: string) => (
  <DailyGoalBar variant="card" defaultSlug="arabic-egyptian" languages={languages} initialGoals={goals} today={today} timeZone={timeZone} />
);
const setVisibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  hoursStore.reset();
  pathname.value = "/learn/arabic-egyptian";
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each([
  // Local 23:59:40 on the 27th, a minute before the zone's midnight, and a zone whose midnight is not UTC's.
  ["Africa/Cairo", "2026-11-27T21:59:40Z", "2026-11-27"],
  ["Pacific/Auckland", "2026-11-27T10:59:40Z", "2026-11-27"],
  ["America/Los_Angeles", "2026-11-28T07:59:40Z", "2026-11-27"],
])("the midnight reset in %s", (zone, before, day) => {
  it("goes from 15 of 20 to 0 of 20 once the local day changes, with no word about yesterday", () => {
    vi.setSystemTime(new Date(before));
    render(bar(day, zone));
    expect(screen.getByText("15 of 20 min")).toBeTruthy();

    act(() => {
      vi.setSystemTime(new Date(Date.parse(before) + 60_000));
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText("0 of 20 min")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByRole("progressbar").firstElementChild!.getAttribute("style")).toContain("width: 0%");
    expect(document.body.textContent).not.toMatch(/yesterday|missed|streak|lost|behind/i);
  });

  it("shows a value written after midnight from zero", () => {
    vi.setSystemTime(new Date(before));
    render(bar(day, zone));
    act(() => {
      vi.setSystemTime(new Date(Date.parse(before) + 120_000));
      vi.advanceTimersByTime(30_000);
    });
    const newDay = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(Date.parse(before) + 120_000));
    act(() => hoursStore.setToday("arz", newDay, 60));
    expect(screen.getByText("1 of 20 min")).toBeTruthy();
  });
});

describe("the midnight check", () => {
  it("runs again when a hidden tab becomes visible, without waiting for the timer", () => {
    vi.setSystemTime(new Date("2026-11-27T21:59:40Z"));
    render(bar("2026-11-27", "Africa/Cairo"));
    act(() => {
      setVisibility("hidden");
      vi.setSystemTime(new Date("2026-11-27T22:30:00Z"));
      setVisibility("visible");
    });
    expect(screen.getByText("0 of 20 min")).toBeTruthy();
  });

  it("leaves the value alone while it is still the same local day", () => {
    vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
    render(bar("2026-11-27", "Africa/Cairo"));
    act(() => {
      vi.setSystemTime(new Date("2026-11-27T10:20:00Z"));
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByText("15 of 20 min")).toBeTruthy();
  });

  it("stops its timer and listener on unmount", () => {
    vi.setSystemTime(new Date("2026-11-27T10:00:00Z"));
    const { unmount } = render(bar("2026-11-27", "UTC"));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
