import { beforeEach, describe, expect, it, vi } from "vitest";
import { hoursStore } from "@/lib/hours/store";

beforeEach(() => hoursStore.reset());

describe("hoursStore today (spec 014)", () => {
  it("sets and reads today's seconds with their day, and notifies", () => {
    const listener = vi.fn();
    hoursStore.subscribe(listener);
    hoursStore.setToday("arz", "2026-11-27", 720);
    expect(hoursStore.getTodaySnapshot()).toEqual({ arz: { day: "2026-11-27", seconds: 720 } });
    expect(listener).toHaveBeenCalledTimes(1);
    hoursStore.setToday("arz", "2026-11-27", 720);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("seeds from the server", () => {
    hoursStore.seedToday({ arz: 300, es: 0 }, "2026-11-27");
    expect(hoursStore.getTodaySnapshot()).toEqual({ arz: { day: "2026-11-27", seconds: 300 }, es: { day: "2026-11-27", seconds: 0 } });
  });

  it("does not let an older server render lower a newer heartbeat", () => {
    const seen = hoursStore.version();
    hoursStore.setToday("arz", "2026-11-27", 900);
    hoursStore.seedToday({ arz: 300 }, "2026-11-27", seen);
    expect(hoursStore.getTodaySnapshot().arz.seconds).toBe(900);
    hoursStore.seedToday({ arz: 300 }, "2026-11-27");
    expect(hoursStore.getTodaySnapshot().arz.seconds).toBe(900);
  });

  it("lets a new day replace an old one", () => {
    hoursStore.setToday("arz", "2026-11-26", 900);
    hoursStore.seedToday({ arz: 0 }, "2026-11-27");
    expect(hoursStore.getTodaySnapshot().arz).toEqual({ day: "2026-11-27", seconds: 0 });
  });

  it("is cleared by reset and has a frozen empty server snapshot", () => {
    hoursStore.setToday("arz", "2026-11-27", 5);
    hoursStore.reset();
    expect(hoursStore.getTodaySnapshot()).toEqual({});
    expect(hoursStore.getTodayServerSnapshot()).toEqual({});
  });
});

describe("hoursStore", () => {
  it("seeds totals and notifies subscribers", () => {
    const listener = vi.fn();
    const off = hoursStore.subscribe(listener);
    hoursStore.seed({ arz: 3600 });
    expect(hoursStore.getSnapshot()).toEqual({ arz: 3600 });
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    hoursStore.set("arz", 4000);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not let an older server render lower a newer heartbeat total", () => {
    const seenBefore = hoursStore.version();
    hoursStore.set("arz", 5000);
    hoursStore.seed({ arz: 3600 }, seenBefore);
    expect(hoursStore.getSnapshot().arz).toBe(5000);
  });

  it("keeps the snapshot stable when nothing changes", () => {
    hoursStore.seed({ arz: 100 });
    const first = hoursStore.getSnapshot();
    hoursStore.seed({ arz: 100 });
    hoursStore.set("arz", 100);
    expect(hoursStore.getSnapshot()).toBe(first);
  });

  it("returns a stable, empty server snapshot", () => {
    expect(hoursStore.getServerSnapshot()).toBe(hoursStore.getServerSnapshot());
    expect(hoursStore.getServerSnapshot()).toEqual({});
  });

  it("keeps other languages when one changes", () => {
    hoursStore.seed({ arz: 100, es: 50 });
    hoursStore.set("arz", 200);
    expect(hoursStore.getSnapshot()).toEqual({ arz: 200, es: 50 });
  });
});
