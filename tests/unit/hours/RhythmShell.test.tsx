import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RhythmGrid } from "@/components/roadmap/RhythmGrid";
import { buildRhythm, type RangeId } from "@/lib/hours/rhythm";

// The action is a plain function that either rejects (offline) or hands over to a spy; a spy that returns a rejected promise is reported by the runner.
const mocks = vi.hoisted(() => ({ save: vi.fn(), offline: false }));
const save = mocks.save;
vi.mock("@/lib/hours/settings-actions", () => ({
  saveRhythmRange: (arg: unknown) => (mocks.offline ? Promise.reject(new Error("offline")) : mocks.save(arg)),
}));

beforeEach(() => {
  mocks.offline = false;
  save.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

const today = "2026-11-11"; // a Wednesday
const rhythm = buildRhythm({
  today,
  secondsByDay: { "2026-11-11": 12 * 60, "2026-11-10": 14 * 60, "2026-11-08": 25 * 60 },
  addedMinutesByDay: {},
});
function setup(range: RangeId = "3m") {
  const view = render(<RhythmGrid rhythm={rhythm} range={range} />);
  const wrapper = view.container.querySelector<HTMLElement>(".rhythm")!;
  const cell = (day: string) => view.container.querySelector<HTMLButtonElement>(`${range === "1w" || wrapper.dataset.range === "1w" ? ".rhythm-tile" : ".rhythm-cell"}[data-day="${day}"]`)!;
  return { ...view, wrapper, cell };
}
const line = () => document.querySelector("[aria-live='polite']")!.textContent;
const tabStops = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>("[data-day]")].filter((b) => b.tabIndex === 0);

describe("RhythmShell: the range", () => {
  it("has a labelled Show select with the four ranges, set to the saved one", () => {
    setup("6m");
    const select = screen.getByLabelText("Show") as HTMLSelectElement;
    expect([...select.options].map((o) => [o.value, o.textContent])).toEqual([
      ["1w", "1 week"],
      ["1m", "1 month"],
      ["3m", "3 months"],
      ["6m", "6 months"],
    ]);
    expect(select.value).toBe("6m");
  });

  it("opens on 3 months by default", () => {
    const { wrapper } = setup();
    expect(wrapper.dataset.range).toBe("3m");
    expect((screen.getByLabelText("Show") as HTMLSelectElement).value).toBe("3m");
  });

  it("changes the range at once and saves it", async () => {
    const { wrapper } = setup();
    await act(async () => fireEvent.change(screen.getByLabelText("Show"), { target: { value: "1w" } }));
    expect(wrapper.dataset.range).toBe("1w");
    expect(save).toHaveBeenCalledWith({ range: "1w" });
  });

  it("keeps working, with no error shown, when the save fails", async () => {
    mocks.offline = true;
    const { wrapper } = setup();
    await act(async () => fireEvent.change(screen.getByLabelText("Show"), { target: { value: "1m" } }));
    expect(wrapper.dataset.range).toBe("1m");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is a native select a keyboard can use", () => {
    setup();
    expect(screen.getByLabelText("Show").tagName).toBe("SELECT");
  });
});

describe("RhythmShell: reading a day", () => {
  it("opens with today selected and its minutes under the calendar", () => {
    const { cell } = setup();
    expect(line()).toBe("Today · 12 minutes watched");
    expect(cell(today).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the minutes of the day that is clicked, and marks only that day", () => {
    const { cell } = setup();
    fireEvent.click(cell("2026-11-10"));
    expect(line()).toBe("Tuesday 10 November · 14 minutes watched");
    expect(cell("2026-11-10").getAttribute("aria-pressed")).toBe("true");
    expect(cell(today).getAttribute("aria-pressed")).toBe("false");
    expect(document.querySelectorAll(".rhythm-cell[aria-pressed='true']")).toHaveLength(1);
  });

  it("says Rest day for a rest day", () => {
    const { cell } = setup();
    fireEvent.click(cell("2026-11-09"));
    expect(line()).toBe("Monday 9 November · Rest day");
  });

  it("tells assistive technology politely and does not move focus", () => {
    const { cell } = setup();
    expect(document.querySelector("[aria-live='polite']")).toBeTruthy();
    cell(today).focus();
    fireEvent.click(cell("2026-11-10"));
    expect(document.activeElement).toBe(cell(today));
  });

  it("goes back to today when the range changes", async () => {
    const { cell } = setup();
    fireEvent.click(cell("2026-11-10"));
    await act(async () => fireEvent.change(screen.getByLabelText("Show"), { target: { value: "1m" } }));
    expect(line()).toBe("Today · 12 minutes watched");
    expect(cell(today).getAttribute("aria-pressed")).toBe("true");
  });

  it("reads the tiles too, in 1 week", () => {
    const { cell } = setup("1w");
    fireEvent.click(cell("2026-11-08"));
    expect(line()).toBe("Sunday 8 November · 25 minutes watched");
  });
});

describe("RhythmShell: keyboard", () => {
  it("has exactly one tab stop, on today at first", () => {
    const { container, cell } = setup();
    expect(tabStops(container)).toEqual([cell(today)]);
  });

  it("moves the one tab stop and the focus with the arrow keys", () => {
    const { container, cell } = setup();
    fireEvent.keyDown(cell(today), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell("2026-11-04"));
    expect(tabStops(container)).toEqual([cell("2026-11-04")]);
    fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
    expect(document.activeElement).toBe(cell("2026-11-03"));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell(today));
    expect(tabStops(container)).toHaveLength(1);
  });

  it("goes to the first and last day of the week with Home and End", () => {
    const { cell } = setup();
    fireEvent.keyDown(cell(today), { key: "Home" });
    expect(document.activeElement).toBe(cell("2026-11-09"));
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(cell(today)); // this week ends at today
  });

  it("stays put at the edge of the calendar", () => {
    const { cell } = setup();
    fireEvent.keyDown(cell(today), { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(cell(today));
  });

  it("does not move focus onto days the range leaves blank", async () => {
    const { cell } = setup("1m");
    // 30 days back from the 11th is the 13th of October; days before that in the same column are blank.
    let day = today;
    for (let i = 0; i < 6; i++) {
      fireEvent.keyDown(document.activeElement === document.body ? cell(day) : document.activeElement!, { key: "ArrowLeft" });
      day = (document.activeElement as HTMLElement).dataset.day!;
    }
    expect(day >= "2026-10-12").toBe(true);
  });

  it("moves one day at a time in the 1 week tiles", () => {
    const { cell } = setup("1w");
    fireEvent.keyDown(cell(today), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cell("2026-11-10"));
    fireEvent.keyDown(document.activeElement!, { key: "Home" });
    expect(document.activeElement).toBe(cell("2026-11-05"));
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(document.activeElement).toBe(cell(today));
  });

  it("selects with Enter and Space (they are real buttons)", () => {
    const { cell } = setup();
    expect(cell(today).tagName).toBe("BUTTON");
    expect(cell(today).getAttribute("type")).toBe("button");
  });

  it("leaves other keys alone", () => {
    const { cell } = setup();
    cell(today).focus();
    const notPrevented = fireEvent.keyDown(cell(today), { key: "a" });
    expect(notPrevented).toBe(true);
    expect(document.activeElement).toBe(cell(today));
  });
});

describe("RhythmShell: narrow screens", () => {
  it("scrolls the grid to today, the latest week, on open and when the range changes", async () => {
    const lefts: number[] = [];
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 480 });
    const original = Object.getOwnPropertyDescriptor(Element.prototype, "scrollLeft");
    Object.defineProperty(HTMLElement.prototype, "scrollLeft", { configurable: true, get: () => 0, set: (v: number) => void lefts.push(v) });
    try {
      setup("6m");
      expect(lefts.at(-1)).toBe(480);
      lefts.length = 0;
      await act(async () => fireEvent.change(screen.getByLabelText("Show"), { target: { value: "3m" } }));
      expect(lefts.at(-1)).toBe(480);
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollLeft;
      if (original) Object.defineProperty(Element.prototype, "scrollLeft", original);
    }
  });

  it("has a scroll container that only the grid uses, and a card that can shrink", () => {
    const { container } = setup();
    expect(container.querySelector(".rhythm-scroll")?.className).toContain("overflow-x-auto");
    expect(container.querySelector("section")?.className).toContain("min-w-0");
  });
});
