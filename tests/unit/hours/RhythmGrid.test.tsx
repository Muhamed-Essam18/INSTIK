import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RhythmGrid } from "@/components/roadmap/RhythmGrid";
import { buildRhythm, formatSummary, type RangeId } from "@/lib/hours/rhythm";

vi.mock("@/lib/hours/settings-actions", () => ({ saveRhythmRange: vi.fn().mockResolvedValue({ ok: true }) }));

afterEach(cleanup);

const today = "2026-11-11"; // a Wednesday
const seconds = { "2026-11-10": 14 * 60, "2026-11-09": 6 * 60, "2026-11-08": 25 * 60, "2026-11-05": 59 };
const added = { "2026-11-06": 30 };
const rhythm = buildRhythm({ today, secondsByDay: seconds, addedMinutesByDay: added });
const setup = (range: RangeId = "3m", r = rhythm) => render(<RhythmGrid rhythm={r} range={range} />);
const cell = (container: HTMLElement, day: string, kind = ".rhythm-cell") => container.querySelector<HTMLButtonElement>(`${kind}[data-day="${day}"]`)!;

describe("RhythmGrid", () => {
  it("has the heading, the key and the no-streaks line", () => {
    const { container } = setup();
    expect(screen.getByRole("heading", { name: "Your rhythm" })).toBeTruthy();
    expect(screen.getByText("Less", { exact: false })).toBeTruthy();
    expect(screen.getByText("More", { exact: false })).toBeTruthy();
    expect(container.querySelectorAll("[class*='rhythm-key-']")).toHaveLength(4);
    expect(screen.getByText("No streaks. A rest day never costs you anything.")).toBeTruthy();
  });

  it("makes every day a button with a label and the same text on hover", () => {
    const { container } = setup();
    const day = cell(container, "2026-11-10");
    expect(day.tagName).toBe("BUTTON");
    expect(day.getAttribute("aria-label")).toBe("Tuesday 10 November, 14 minutes");
    expect(day.getAttribute("title")).toBe(day.getAttribute("aria-label"));
    expect(cell(container, "2026-11-07").getAttribute("aria-label")).toBe("Saturday 7 November, rest day");
    expect(cell(container, today).getAttribute("aria-label")).toBe("Wednesday 11 November, rest day, today");
    for (const b of container.querySelectorAll("[data-day]")) {
      expect(b.getAttribute("aria-label")).toBeTruthy();
      expect(b.getAttribute("title")).toBe(b.getAttribute("aria-label"));
    }
  });

  it("shades days in four steps by minutes", () => {
    const { container } = setup();
    expect(cell(container, "2026-11-07").dataset.step).toBe("0"); // nothing
    expect(cell(container, "2026-11-05").dataset.step).toBe("0"); // 59 s is a rest day
    expect(cell(container, "2026-11-09").dataset.step).toBe("1"); // 6 min
    expect(cell(container, "2026-11-10").dataset.step).toBe("2"); // 14 min
    expect(cell(container, "2026-11-08").dataset.step).toBe("3"); // 25 min
    expect(cell(container, "2026-11-06").dataset.step).toBe("3"); // 30 added min
    expect(cell(container, "2026-11-06").dataset.minutes).toBe("30");
  });

  it("selects today first", () => {
    const { container } = setup();
    expect(cell(container, today).getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(2); // today in the tiles and in the grid
  });

  it("draws no cell after today: this week's column ends at today", () => {
    const { container } = setup();
    expect(cell(container, "2026-11-12")).toBeNull();
    const days = [...container.querySelectorAll<HTMLElement>(".rhythm-cell")].map((d) => d.dataset.day!);
    expect(days.every((d) => d <= today)).toBe(true);
  });

  it("tags every day and column with the smallest range that holds it, so the page can blank or hide them", () => {
    const { container } = setup();
    expect(cell(container, today).dataset.from).toBe("1w");
    expect(cell(container, "2026-11-04").dataset.from).toBe("1m");
    expect(cell(container, "2026-10-01").dataset.from).toBe("3m");
    expect(cell(container, "2026-08-01").dataset.from).toBe("6m");
    const cols = [...container.querySelectorAll<HTMLElement>(".rhythm-col")];
    expect(cols[cols.length - 1].dataset.from).toBe("1w");
    expect(cols[0].dataset.from).toBe("6m");
  });

  it("leaves days before the 6 month period as unlabelled blank cells that are not buttons", () => {
    const { container } = setup();
    const blanks = container.querySelectorAll(".rhythm-blank");
    expect(blanks.length).toBeGreaterThan(0);
    for (const b of blanks) {
      expect(b.tagName).toBe("SPAN");
      expect(b.getAttribute("aria-hidden")).toBe("true");
      expect(b.getAttribute("aria-label")).toBeNull();
    }
  });

  it("draws the last seven days as tiles, oldest first, each with weekday and minutes", () => {
    const { container } = setup();
    const tiles = [...container.querySelectorAll<HTMLButtonElement>(".rhythm-tile")];
    expect(tiles.map((t) => t.dataset.day)).toEqual(["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"]);
    expect(cell(container, "2026-11-10", ".rhythm-tile").textContent).toBe("Tue\n14 min");
    expect(cell(container, "2026-11-07", ".rhythm-tile").textContent).toBe("Sat");
  });

  it("has weekday labels and a scroll container for the grid", () => {
    const { container } = setup();
    expect(container.querySelector(".rhythm-weekdays")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".rhythm-weekdays")?.textContent).toBe("MonWedFriSun");
    expect(container.querySelector(".rhythm-scroll")?.className).toContain("overflow-x-auto");
  });

  it("opens on the saved range", () => {
    const { container } = setup("1w");
    expect(container.querySelector(".rhythm")?.getAttribute("data-range")).toBe("1w");
    expect((screen.getByLabelText("Show") as HTMLSelectElement).value).toBe("1w");
  });

  it("writes all four summaries and each matches the days drawn for that range", () => {
    const { container } = setup();
    const summaries = [...container.querySelectorAll<HTMLElement>(".rhythm-summary")];
    expect(summaries.map((s) => s.dataset.for)).toEqual(["1w", "1m", "3m", "6m"]);
    for (const s of summaries) expect(s.textContent).toBe(formatSummary(rhythm.summaries[s.dataset.for as RangeId]));
    expect(summaries[0].textContent).toBe("4 days, 1h 15m in this period"); // 6 + 14 + 25 + 30 added
  });

  it("is kind when nothing is watched yet", () => {
    const empty = buildRhythm({ today, secondsByDay: {}, addedMinutesByDay: {} });
    setup("3m", empty);
    expect(screen.getAllByText("0 days, 0h 0m in this period").length).toBe(4);
    expect(document.querySelector("[aria-live='polite']")?.textContent).toBe("Today · Rest day");
  });

  it("uses no streak, missed or lost wording beyond the 'No streaks' line", () => {
    const { container } = setup();
    const text = (container.textContent ?? "").replace("No streaks.", "");
    expect(text).not.toMatch(/streak|missed|lost|broken/i);
    const labels = [...container.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join(" ");
    expect(labels).not.toMatch(/streak|missed|lost|broken|not yet/i);
  });

  it("puts no dots or marks inside the days", () => {
    const { container } = setup();
    for (const c of container.querySelectorAll(".rhythm-cell")) expect(c.children).toHaveLength(0);
    expect(within(container).queryAllByText("•")).toHaveLength(0);
  });
});
