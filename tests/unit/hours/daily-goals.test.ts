import { beforeEach, describe, expect, it, vi } from "vitest";

// getDailyGoals against a small stand-in for the three tables it reads.
type Session = { userId: string; languageCode: string; day: Date; seconds: number };
const state = vi.hoisted(() => ({
  user: { timeZone: null as string | null },
  profiles: [] as { userId: string; languageCode: string; minutesPerDay: number }[],
  sessions: [] as { userId: string; languageCode: string; day: Date; seconds: number }[],
  manual: [] as { userId: string; languageCode: string; minutes: number; day: Date }[],
}));

vi.mock("@/lib/db", () => ({
  db: () => ({
    user: { findUnique: async () => ({ timeZone: state.user.timeZone }) },
    learnerLanguage: {
      findMany: async ({ where }: { where: { userId: string } }) => state.profiles.filter((p) => p.userId === where.userId),
    },
    watchSession: {
      groupBy: async ({ where }: { where: { userId: string; day: Date } }) => {
        const byLang = new Map<string, number>();
        for (const s of state.sessions as Session[]) {
          if (s.userId === where.userId && s.day.getTime() === where.day.getTime()) byLang.set(s.languageCode, (byLang.get(s.languageCode) ?? 0) + s.seconds);
        }
        return [...byLang].map(([languageCode, seconds]) => ({ languageCode, _sum: { seconds } }));
      },
    },
  }),
}));
vi.mock("@/lib/content", () => ({ getVideos: async () => [] }));

import { getDailyGoals } from "@/lib/hours/queries";

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const NOW = Date.parse("2026-11-27T10:00:00Z");

beforeEach(() => {
  state.user.timeZone = "UTC";
  state.profiles = [{ userId: "u1", languageCode: "arz", minutesPerDay: 20 }];
  state.sessions = [];
  state.manual = [];
});

describe("getDailyGoals", () => {
  it("gives the goal from the profile and today's counted seconds", async () => {
    state.sessions = [
      { userId: "u1", languageCode: "arz", day: day("2026-11-27"), seconds: 500 },
      { userId: "u1", languageCode: "arz", day: day("2026-11-27"), seconds: 220 },
    ];
    expect(await getDailyGoals("u1", NOW)).toEqual({ timeZone: "UTC", today: "2026-11-27", goals: { arz: { minutesPerDay: 20, todaySeconds: 720 } } });
  });

  it("ignores yesterday's rows, other learners' rows and added time", async () => {
    state.sessions = [
      { userId: "u1", languageCode: "arz", day: day("2026-11-26"), seconds: 900 },
      { userId: "u2", languageCode: "arz", day: day("2026-11-27"), seconds: 900 },
    ];
    state.manual = [{ userId: "u1", languageCode: "arz", minutes: 60, day: day("2026-11-27") }];
    expect((await getDailyGoals("u1", NOW)).goals.arz.todaySeconds).toBe(0);
  });

  it("gives each language its own goal and seconds, and nothing for a language with no profile", async () => {
    state.profiles.push({ userId: "u1", languageCode: "es", minutesPerDay: 30 });
    state.sessions = [
      { userId: "u1", languageCode: "es", day: day("2026-11-27"), seconds: 600 },
      { userId: "u1", languageCode: "fr", day: day("2026-11-27"), seconds: 600 },
    ];
    const { goals } = await getDailyGoals("u1", NOW);
    expect(goals).toEqual({ arz: { minutesPerDay: 20, todaySeconds: 0 }, es: { minutesPerDay: 30, todaySeconds: 600 } });
  });

  it("follows a changed minutes-per-day setting on the next read", async () => {
    expect((await getDailyGoals("u1", NOW)).goals.arz.minutesPerDay).toBe(20);
    state.profiles[0].minutesPerDay = 30;
    expect((await getDailyGoals("u1", NOW)).goals.arz.minutesPerDay).toBe(30);
  });

  it("falls back to UTC when no zone is stored", async () => {
    state.user.timeZone = null;
    expect(await getDailyGoals("u1", NOW)).toMatchObject({ timeZone: "UTC", today: "2026-11-27" });
  });

  it("decides today in the learner's own zone, near their midnight", async () => {
    state.user.timeZone = "Pacific/Auckland"; // UTC+13 in November: 22:30 UTC on the 26th is 11:30 on the 27th there
    state.sessions = [{ userId: "u1", languageCode: "arz", day: day("2026-11-27"), seconds: 300 }];
    const result = await getDailyGoals("u1", Date.parse("2026-11-26T22:30:00Z"));
    expect(result.today).toBe("2026-11-27");
    expect(result.goals.arz.todaySeconds).toBe(300);
    state.user.timeZone = "America/Los_Angeles"; // still the 26th there
    expect((await getDailyGoals("u1", Date.parse("2026-11-27T03:00:00Z"))).today).toBe("2026-11-26");
  });

  it("gives nothing for a learner with no profile", async () => {
    expect((await getDailyGoals("nobody", NOW)).goals).toEqual({});
  });
});
