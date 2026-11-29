import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DailyGoalBar } from "@/components/shell/DailyGoalBar";
import { HoursCard } from "@/components/shell/HoursCard";
import { hoursStore } from "@/lib/hours/store";
import { pathname } from "../../helpers/next-navigation";

vi.mock("next/navigation", () => import("../../helpers/next-navigation"));

const languages = [
  { slug: "arabic-egyptian", code: "arz" },
  { slug: "spanish", code: "es" },
];
const TODAY = "2026-11-27";
const goals = { arz: { minutesPerDay: 20, todaySeconds: 720 }, es: { minutesPerDay: 30, todaySeconds: 60 } };

const bar = (props: Partial<Parameters<typeof DailyGoalBar>[0]> = {}) => (
  <DailyGoalBar variant="card" defaultSlug="arabic-egyptian" languages={languages} initialGoals={goals} today={TODAY} timeZone="UTC" {...props} />
);
const progressbar = () => screen.getByRole("progressbar", { name: "Today" });
const fill = () => progressbar().firstElementChild as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`));
  hoursStore.reset();
  pathname.value = "/learn/arabic-egyptian";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DailyGoalBar", () => {
  it("shows Today, 12 of 20 min and a 60% fill, for the card and for the strip", () => {
    for (const variant of ["card", "strip"] as const) {
      const { unmount } = render(bar({ variant }));
      expect(screen.getByText("Today")).toBeTruthy();
      expect(screen.getByText("12 of 20 min")).toBeTruthy();
      expect(fill().style.width).toBe("60%");
      unmount();
    }
  });

  it("shows an empty bar when nothing has been watched", () => {
    render(bar({ initialGoals: { arz: { minutesPerDay: 20, todaySeconds: 0 } } }));
    expect(screen.getByText("0 of 20 min")).toBeTruthy();
    expect(fill().style.width).toBe("0%");
  });

  it("is a progress bar with a label, a range, a value and spoken words, and the visible words too", () => {
    render(bar());
    const p = progressbar();
    expect(p.getAttribute("aria-valuemin")).toBe("0");
    expect(p.getAttribute("aria-valuemax")).toBe("20");
    expect(p.getAttribute("aria-valuenow")).toBe("12");
    expect(p.getAttribute("aria-valuetext")).toBe("12 of 20 minutes");
    expect(screen.getByText("12 of 20 min")).toBeTruthy();
  });

  it("follows the language in the URL, with its own goal and minutes", () => {
    pathname.value = "/learn/spanish";
    render(bar());
    expect(screen.getByText("1 of 30 min")).toBeTruthy();
    expect(progressbar().getAttribute("aria-valuemax")).toBe("30");
  });

  it("renders nothing when the language has no goal (no profile yet)", () => {
    const { container } = render(bar({ initialGoals: { es: goals.es } }));
    expect(container.firstChild).toBeNull();
  });
});

describe("DailyGoalBar moves with the pill", () => {
  it("updates the bar and the Hours pill from the same heartbeat writes, with no remount", () => {
    render(
      <>
        <HoursCard defaultSlug="arabic-egyptian" languages={languages} initialTotals={{ arz: 3600 }} goal={bar()} />
      </>,
    );
    expect(screen.getByText("12 of 20 min")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Hours: 1 hour/ })).toBeTruthy();
    act(() => {
      hoursStore.set("arz", 3600 + 180);
      hoursStore.setToday("arz", TODAY, 900);
    });
    expect(screen.getByText("15 of 20 min")).toBeTruthy();
    expect(fill().style.width).toBe("75%");
    expect(progressbar().getAttribute("aria-valuenow")).toBe("15");
    expect(progressbar().getAttribute("aria-valuetext")).toBe("15 of 20 minutes");
    expect(screen.getByRole("link", { name: /Hours: 1 hour 3 minutes/ })).toBeTruthy();
  });

  it("never lowers the bar when an older server render arrives after a heartbeat", () => {
    render(bar());
    const seen = hoursStore.version();
    act(() => hoursStore.setToday("arz", TODAY, 900));
    act(() => hoursStore.seedToday({ arz: 720 }, TODAY, seen));
    expect(screen.getByText("15 of 20 min")).toBeTruthy();
  });
});

describe("DailyGoalBar reaching the goal", () => {
  const at = (seconds: number) => render(bar({ initialGoals: { arz: { minutesPerDay: 20, todaySeconds: seconds } } }));

  it("is done exactly at the goal, calmly", () => {
    at(1200);
    expect(screen.getByText("20 of 20 min · done for today")).toBeTruthy();
    expect(fill().style.width).toBe("100%");
    expect(progressbar().getAttribute("aria-valuenow")).toBe("20");
    expect(progressbar().getAttribute("aria-valuetext")).toBe("20 of 20 minutes, done for today");
  });

  it("is not done one second before", () => {
    at(1199);
    expect(screen.getByText("19 of 20 min")).toBeTruthy();
  });

  it("stays full with the same words when watching goes past the goal, while the pill keeps growing", () => {
    render(<HoursCard defaultSlug="arabic-egyptian" languages={languages} initialTotals={{ arz: 3600 }} goal={bar({ initialGoals: { arz: { minutesPerDay: 20, todaySeconds: 1190 } } })} />);
    act(() => {
      hoursStore.set("arz", 3600 + 600);
      hoursStore.setToday("arz", TODAY, 1500);
    });
    expect(screen.getByText("20 of 20 min · done for today")).toBeTruthy();
    expect(screen.queryByText(/25/)).toBeNull();
    expect(fill().style.width).toBe("100%");
    expect(screen.getByRole("link", { name: /Hours: 1 hour 10 minutes/ })).toBeTruthy();
  });

  it("uses no red or warning styling, no alert and no icon in any state", () => {
    for (const seconds of [0, 720, 1200, 5000]) {
      const { container, unmount } = at(seconds);
      expect(container.innerHTML).not.toMatch(/red|warn|alert|danger|coral-text/i);
      expect(container.querySelector('[role="alert"], svg')).toBeNull();
      unmount();
    }
  });
});
