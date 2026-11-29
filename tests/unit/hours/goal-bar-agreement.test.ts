import { beforeEach, describe, expect, it, vi } from "vitest";

// The bar, Hours and Done for today must read one figure (SC-003): both queries run against the same rows.
const state = vi.hoisted(() => ({
  sessions: [] as { userId: string; languageCode: string; videoSlug: string; day: Date; seconds: number }[],
  manual: [] as { userId: string; languageCode: string; minutes: number }[],
}));

vi.mock("@/lib/db", () => ({
  db: () => ({
    user: { findUnique: async () => ({ timeZone: "Africa/Cairo" }) },
    learnerLanguage: { findMany: async () => [{ languageCode: "arz", minutesPerDay: 20 }] },
    watchSession: {
      groupBy: async ({ where }: { where: { userId: string; day: Date } }) => {
        const total = state.sessions.filter((s) => s.userId === where.userId && s.day.getTime() === where.day.getTime()).reduce((n, s) => n + s.seconds, 0);
        return [{ languageCode: "arz", _sum: { seconds: total } }];
      },
      aggregate: async ({ where }: { where: { userId: string; languageCode: string } }) => ({
        _sum: { seconds: state.sessions.filter((s) => s.userId === where.userId && s.languageCode === where.languageCode).reduce((n, s) => n + s.seconds, 0) },
      }),
      findMany: async ({ where }: { where: { userId: string; languageCode: string; day: Date } }) =>
        state.sessions.filter((s) => s.userId === where.userId && s.languageCode === where.languageCode && s.day.getTime() === where.day.getTime()),
    },
    manualTime: {
      aggregate: async () => ({ _sum: { minutes: state.manual.reduce((n, m) => n + m.minutes, 0) } }),
    },
  }),
}));
vi.mock("@/lib/content", () => ({ getVideos: async () => [] }));

import { goalProgress } from "@/lib/hours/goal-bar";
import { getDailyGoals, getLanguageHours } from "@/lib/hours/queries";

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
// 23:30 UTC on the 27th is already the 28th in Cairo (UTC+2): "today" must be the learner's day for both reads.
const NOW = Date.parse("2026-11-27T23:30:00Z");

beforeEach(() => {
  state.sessions = [
    { userId: "u1", languageCode: "arz", videoSlug: "a", day: day("2026-11-28"), seconds: 400 },
    { userId: "u1", languageCode: "arz", videoSlug: "b", day: day("2026-11-28"), seconds: 335 },
    { userId: "u1", languageCode: "arz", videoSlug: "a", day: day("2026-11-27"), seconds: 1200 },
  ];
  state.manual = [{ userId: "u1", languageCode: "arz", minutes: 90 }];
});

describe("the bar and Done for today read the same figure", () => {
  it("gives the same seconds, the same day and the same whole minutes", async () => {
    const goals = await getDailyGoals("u1", NOW);
    const hours = await getLanguageHours("u1", "arz", NOW);
    expect(goals.today).toBe(hours.today);
    expect(goals.today).toBe("2026-11-28");
    expect(goals.goals.arz.todaySeconds).toBe(hours.todaySeconds);
    expect(hours.todaySeconds).toBe(735);
    expect(goalProgress({ seconds: goals.goals.arz.todaySeconds, minutesPerDay: 20 }).minutes).toBe(Math.floor(hours.todaySeconds / 60));
  });

  it("is not moved by added time, which still counts toward the total", async () => {
    const before = await getDailyGoals("u1", NOW);
    state.manual.push({ userId: "u1", languageCode: "arz", minutes: 600 });
    const after = await getDailyGoals("u1", NOW);
    expect(after.goals.arz.todaySeconds).toBe(before.goals.arz.todaySeconds);
    expect((await getLanguageHours("u1", "arz", NOW)).addedMinutes).toBe(690);
  });
});
