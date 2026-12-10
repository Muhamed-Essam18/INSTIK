import { beforeEach, describe, expect, it, vi } from "vitest";

// getRhythmSource and getRoadmapView against a small stand-in for the tables they read.
type Row = { userId: string; languageCode: string; day: Date };
const state = vi.hoisted(() => ({
  user: { timeZone: "UTC" as string | null, rhythmRange: null as string | null },
  sessions: [] as { userId: string; languageCode: string; videoSlug: string; day: Date; seconds: number }[],
  manual: [] as { id: string; userId: string; languageCode: string; minutes: number; day: Date; createdAt: Date }[],
}));

const sumBy = <T extends Row>(rows: T[], where: { userId: string; languageCode?: string; day?: { gte: Date } }, value: (r: T) => number) => {
  const byDay = new Map<number, { day: Date; sum: number }>();
  for (const r of rows) {
    if (r.userId !== where.userId) continue;
    if (where.languageCode && r.languageCode !== where.languageCode) continue;
    if (where.day && r.day < where.day.gte) continue;
    const e = byDay.get(r.day.getTime()) ?? { day: r.day, sum: 0 };
    e.sum += value(r);
    byDay.set(r.day.getTime(), e);
  }
  return [...byDay.values()];
};

vi.mock("@/lib/db", () => ({
  db: () => ({
    user: { findUnique: async () => ({ ...state.user, remindersOn: false, hourSound: false }) },
    learnerLanguage: { findUnique: async () => ({ level: 3, minutesPerDay: 20 }) },
    languageLevel: { findMany: async () => [{ minHours: 0 }, { minHours: 40 }, { minHours: 120 }, { minHours: 240 }, { minHours: 480 }, { minHours: 800 }, { minHours: 1200 }] },
    watchSession: {
      groupBy: async ({ where, by }: { where: { userId: string; languageCode?: string; day?: { gte: Date } }; by: string[] }) => {
        if (by.includes("videoSlug")) {
          return state.sessions
            .filter((s) => s.userId === where.userId && s.languageCode === where.languageCode)
            .map((s) => ({ day: s.day, videoSlug: s.videoSlug, _sum: { seconds: s.seconds } }));
        }
        return sumBy(state.sessions, where, (r) => r.seconds).map((e) => ({ day: e.day, _sum: { seconds: e.sum } }));
      },
    },
    manualTime: {
      groupBy: async ({ where }: { where: { userId: string; languageCode?: string; day?: { gte: Date } } }) =>
        sumBy(state.manual, where, (r) => r.minutes).map((e) => ({ day: e.day, _sum: { minutes: e.sum } })),
      findMany: async ({ where }: { where: { userId: string; languageCode: string } }) =>
        state.manual.filter((m) => m.userId === where.userId && m.languageCode === where.languageCode),
    },
  }),
}));
vi.mock("@/lib/content", () => ({ getVideos: async () => [] }));

import { getRhythmSource, getRoadmapView } from "@/lib/hours/queries";

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const NOW = Date.parse("2026-11-11T10:00:00Z");

beforeEach(() => {
  state.user = { timeZone: "UTC", rhythmRange: null };
  state.sessions = [
    { userId: "u1", languageCode: "arz", videoSlug: "a", day: day("2026-11-10"), seconds: 600 },
    { userId: "u1", languageCode: "arz", videoSlug: "b", day: day("2026-11-10"), seconds: 300 },
    { userId: "u1", languageCode: "fra", videoSlug: "c", day: day("2026-11-10"), seconds: 1200 },
    { userId: "u2", languageCode: "arz", videoSlug: "a", day: day("2026-11-10"), seconds: 1200 },
    { userId: "u1", languageCode: "arz", videoSlug: "a", day: day("2025-01-01"), seconds: 600 },
  ];
  state.manual = [
    { id: "m1", userId: "u1", languageCode: "arz", minutes: 10, day: day("2026-11-10"), createdAt: new Date(1) },
    { id: "m2", userId: "u1", languageCode: "arz", minutes: 5, day: day("2026-11-10"), createdAt: new Date(2) },
    { id: "m3", userId: "u1", languageCode: "fra", minutes: 99, day: day("2026-11-09"), createdAt: new Date(3) },
  ];
});

describe("getRhythmSource", () => {
  it("sums counted seconds and added minutes per day for this learner and language, from the start day", async () => {
    const s = await getRhythmSource("u1", "arz", "2026-05-01");
    expect(s.secondsByDay).toEqual({ "2026-11-10": 900 });
    expect(s.addedMinutesByDay).toEqual({ "2026-11-10": 15 });
    expect(s.addedDays).toEqual(["2026-11-10"]);
    expect(s.watchedByDay).toEqual(s.secondsByDay);
  });

  it("leaves out other languages, other learners and days before the start", async () => {
    const s = await getRhythmSource("u1", "fra", "2026-05-01");
    expect(s.secondsByDay).toEqual({ "2026-11-10": 1200 });
    expect(s.addedMinutesByDay).toEqual({ "2026-11-09": 99 });
  });
});

describe("getRoadmapView minutes per day", () => {
  it("shows the same minutes as the rows: watching plus added time on the learner's day", async () => {
    const view = await getRoadmapView("u1", "arz", NOW);
    const d = view!.rhythm.columns.flatMap((c) => c.days).find((x) => x.day === "2026-11-10")!;
    expect(d).toMatchObject({ minutes: 15 + 15, state: "watched", step: 3 });
  });

  it("does not mix in another language's rows", async () => {
    const view = await getRoadmapView("u1", "arz", NOW);
    expect(view!.rhythm.columns.flatMap((c) => c.days).find((x) => x.day === "2026-11-09")!.minutes).toBe(0);
  });

  it("returns 3 months until the learner chooses, then their saved range, whichever language is read", async () => {
    expect((await getRoadmapView("u1", "arz", NOW))!.rhythmRange).toBe("3m");
    state.user.rhythmRange = "1w";
    expect((await getRoadmapView("u1", "arz", NOW))!.rhythmRange).toBe("1w");
    state.user.rhythmRange = "nonsense";
    expect((await getRoadmapView("u1", "arz", NOW))!.rhythmRange).toBe("3m");
  });
});
