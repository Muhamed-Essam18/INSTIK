import "server-only";
import { db } from "@/lib/db";
import { getVideos } from "@/lib/content";
import { getLanguageByCode } from "@/lib/languages";
import { hoursToNext, levelProgress, levelStates, nextLevel, type LevelNumber, type Thresholds } from "@/lib/levels/rules";
import { isValidTimeZone, mondayOf, todayIn } from "./days";
import { buildRhythm, parseRange, weekStrip, type RangeId, type Rhythm, type StripDay } from "./rhythm";
import { hoursOf, todaySeconds, totalSeconds, videosToday } from "./totals";

// Reads learner hours. Every query filters by the learner's id; nothing here trusts the client.

/** A calendar day string as the Date Prisma stores for a date-only column. */
export const dayToDate = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
/** The calendar day of a date-only column value. */
export const dateToDay = (date: Date): string => date.toISOString().slice(0, 10);

/** The learner's stored time zone, or UTC while it is unknown. */
export async function getTimeZone(userId: string): Promise<string> {
  const user = await db().user.findUnique({ where: { id: userId }, select: { timeZone: true } });
  return isValidTimeZone(user?.timeZone) ? user.timeZone : "UTC";
}

/** Total seconds for every language the learner has hours in (watched plus added). One grouped query each. */
export async function getHoursByLanguage(userId: string): Promise<Record<string, number>> {
  const [watched, added] = await Promise.all([
    db().watchSession.groupBy({ by: ["languageCode"], where: { userId }, _sum: { seconds: true } }),
    db().manualTime.groupBy({ by: ["languageCode"], where: { userId }, _sum: { minutes: true } }),
  ]);
  const out: Record<string, number> = {};
  for (const row of watched) out[row.languageCode] = row._sum.seconds ?? 0;
  for (const row of added) out[row.languageCode] = (out[row.languageCode] ?? 0) + (row._sum.minutes ?? 0) * 60;
  return out;
}

export type DailyGoals = {
  timeZone: string;
  /** The learner's local day, "YYYY-MM-DD". */
  today: string;
  goals: Record<string, { minutesPerDay: number; todaySeconds: number }>;
};

/**
 * The daily goal bar's numbers for every language the learner has a profile in: the goal from the profile and today's counted watching,
 * with "today" decided in the learner's time zone like everywhere else. Added time is never read, so it cannot move the bar.
 */
export async function getDailyGoals(userId: string, nowMs = Date.now()): Promise<DailyGoals> {
  const timeZone = await getTimeZone(userId);
  const today = todayIn(timeZone, nowMs);
  const [profiles, rows] = await Promise.all([
    db().learnerLanguage.findMany({ where: { userId }, select: { languageCode: true, minutesPerDay: true } }),
    db().watchSession.groupBy({ by: ["languageCode"], where: { userId, day: dayToDate(today) }, _sum: { seconds: true } }),
  ]);
  const seconds = new Map(rows.map((r) => [r.languageCode, r._sum.seconds ?? 0]));
  const goals: DailyGoals["goals"] = {};
  for (const p of profiles) goals[p.languageCode] = { minutesPerDay: p.minutesPerDay, todaySeconds: Math.round(seconds.get(p.languageCode) ?? 0) };
  return { timeZone, today, goals };
}

export type LanguageHours = {
  today: string;
  timeZone: string;
  watchedSeconds: number;
  addedMinutes: number;
  totalSeconds: number;
  todaySeconds: number;
  videosToday: number;
};

/** One language's totals and today's figures, with "today" decided in the learner's time zone. */
export async function getLanguageHours(userId: string, languageCode: string, nowMs = Date.now()): Promise<LanguageHours> {
  const timeZone = await getTimeZone(userId);
  const today = todayIn(timeZone, nowMs);
  const [watched, added, todayRows] = await Promise.all([
    db().watchSession.aggregate({ where: { userId, languageCode }, _sum: { seconds: true } }),
    db().manualTime.aggregate({ where: { userId, languageCode }, _sum: { minutes: true } }),
    db().watchSession.findMany({
      where: { userId, languageCode, day: dayToDate(today) },
      select: { videoSlug: true, seconds: true },
    }),
  ]);
  const rows = todayRows.map((r) => ({ videoSlug: r.videoSlug, day: today, seconds: r.seconds }));
  const watchedSeconds = watched._sum.seconds ?? 0;
  const addedMinutes = added._sum.minutes ?? 0;
  return {
    today,
    timeZone,
    watchedSeconds,
    addedMinutes,
    totalSeconds: totalSeconds(watchedSeconds, addedMinutes),
    todaySeconds: todaySeconds(rows, today),
    videosToday: videosToday(rows, today),
  };
}

/**
 * Counted seconds and added minutes per local day since `fromDay`, for the rhythm and the week strip: two grouped reads, run together, each on
 * the [userId, languageCode, day] index. `watchedByDay` is the same as `secondsByDay`; `addedDays` are the days that have added time.
 */
export async function getRhythmSource(userId: string, languageCode: string, fromDay: string) {
  const [watched, added] = await Promise.all([
    db().watchSession.groupBy({
      by: ["day"],
      where: { userId, languageCode, day: { gte: dayToDate(fromDay) } },
      _sum: { seconds: true },
    }),
    db().manualTime.groupBy({
      by: ["day"],
      where: { userId, languageCode, day: { gte: dayToDate(fromDay) } },
      _sum: { minutes: true },
    }),
  ]);
  const secondsByDay: Record<string, number> = {};
  for (const row of watched) secondsByDay[dateToDay(row.day)] = row._sum.seconds ?? 0;
  const addedMinutesByDay: Record<string, number> = {};
  for (const row of added) addedMinutesByDay[dateToDay(row.day)] = row._sum.minutes ?? 0;
  return { watchedByDay: secondsByDay, secondsByDay, addedMinutesByDay, addedDays: Object.keys(addedMinutesByDay) };
}

export type RoadmapView = LanguageHours & {
  languageName: string;
  level: LevelNumber;
  states: ReturnType<typeof levelStates>;
  /** Hour thresholds L1 to L7 (estimates, from the database), or null when the language has none. */
  thresholds: Thresholds | null;
  progress: number;
  moreHours: number | null;
  nextLevel: LevelNumber | undefined;
  hasEstimates: boolean;
  rhythm: Rhythm;
  /** The learner's saved range for the rhythm calendar (3 months until they choose). */
  rhythmRange: RangeId;
  entries: Array<{ id: string; day: string; minutes: number }>;
  minutesPerDay: number;
  remindersOn: boolean;
  hourSound: boolean;
};

/**
 * Everything the Roadmap shows for one language, computed here from rows; the screen only draws it.
 * Four queries in all: the learner (zone and settings), the profile, the counted time per day and video, and the
 * added entries. Totals, today, the rhythm and the level all come from those rows.
 */
export async function getRoadmapView(userId: string, languageCode: string, nowMs = Date.now()): Promise<RoadmapView | null> {
  const language = getLanguageByCode(languageCode);
  if (!language) return null;
  const [user, profile, levelRows, watchedRows, manualRows] = await Promise.all([
    db().user.findUnique({ where: { id: userId }, select: { timeZone: true, remindersOn: true, hourSound: true, rhythmRange: true } }),
    db().learnerLanguage.findUnique({ where: { userId_languageCode: { userId, languageCode } }, select: { level: true, minutesPerDay: true } }),
    db().languageLevel.findMany({ where: { languageCode }, orderBy: { level: "asc" }, select: { minHours: true } }),
    db().watchSession.groupBy({ by: ["day", "videoSlug"], where: { userId, languageCode }, _sum: { seconds: true } }),
    db().manualTime.findMany({
      where: { userId, languageCode },
      orderBy: [{ day: "desc" }, { createdAt: "desc" }],
      select: { id: true, day: true, minutes: true },
    }),
  ]);
  if (!profile) return null;

  const timeZone = isValidTimeZone(user?.timeZone) ? user.timeZone : "UTC";
  const today = todayIn(timeZone, nowMs);
  const rows = watchedRows.map((r) => ({ videoSlug: r.videoSlug, day: dateToDay(r.day), seconds: r._sum.seconds ?? 0 }));
  const watchedSeconds = rows.reduce((n, r) => n + r.seconds, 0);
  const addedMinutes = manualRows.reduce((n, m) => n + m.minutes, 0);
  const totalSecondsNow = totalSeconds(watchedSeconds, addedMinutes);
  const totalHours = hoursOf(totalSecondsNow);
  const thresholds: Thresholds | null = levelRows.length === 7 ? levelRows.map((r) => r.minHours) : null;
  const level = profile.level as LevelNumber;

  const watchedByDay: Record<string, number> = {};
  for (const r of rows) watchedByDay[r.day] = (watchedByDay[r.day] ?? 0) + r.seconds;
  const addedMinutesByDay: Record<string, number> = {};
  for (const m of manualRows) addedMinutesByDay[dateToDay(m.day)] = (addedMinutesByDay[dateToDay(m.day)] ?? 0) + m.minutes;

  return {
    today,
    timeZone,
    watchedSeconds,
    addedMinutes,
    totalSeconds: totalSecondsNow,
    todaySeconds: todaySeconds(rows, today),
    videosToday: videosToday(rows, today),
    languageName: [language.variety, language.name].filter(Boolean).join(" "),
    level,
    states: levelStates(level),
    thresholds,
    progress: thresholds ? levelProgress(level, totalHours, thresholds) : 0,
    moreHours: thresholds ? hoursToNext(level, totalHours, thresholds) : null,
    nextLevel: nextLevel(level),
    hasEstimates: thresholds !== null,
    rhythm: buildRhythm({ today, secondsByDay: watchedByDay, addedMinutesByDay }),
    rhythmRange: parseRange(user?.rhythmRange),
    entries: manualRows.slice(0, 50).map((e) => ({ id: e.id, day: dateToDay(e.day), minutes: e.minutes })),
    minutesPerDay: profile.minutesPerDay,
    remindersOn: user?.remindersOn ?? false,
    hourSound: user?.hourSound ?? false,
  };
}

export type DoneView = {
  languageName: string;
  todaySeconds: number;
  videosToday: number;
  totalSeconds: number;
  strip: StripDay[];
};

export async function getDoneView(userId: string, languageCode: string, nowMs = Date.now()): Promise<DoneView | null> {
  const language = getLanguageByCode(languageCode);
  if (!language) return null;
  const hours = await getLanguageHours(userId, languageCode, nowMs);
  const source = await getRhythmSource(userId, languageCode, mondayOf(hours.today));
  return {
    languageName: [language.variety, language.name].filter(Boolean).join(" "),
    todaySeconds: hours.todaySeconds,
    videosToday: hours.videosToday,
    totalSeconds: hours.totalSeconds,
    strip: weekStrip({ today: hours.today, ...source }),
  };
}

/** The unfinished video to pick up and the videos already watched, for one learner and language. */
export async function getLibraryProgress(
  userId: string,
  languageCode: string,
  /** Videos the learner can no longer watch are skipped when picking where to pick up. */
  canPlay: (videoSlug: string) => boolean = () => true,
) {
  const language = getLanguageByCode(languageCode);
  const rows = await db().videoProgress.findMany({
    where: { userId, languageCode },
    orderBy: { updatedAt: "desc" },
    select: { videoSlug: true, positionSeconds: true, watched: true },
  });
  // Only Approved videos count: a progress row for any other video shows nowhere.
  const approved = new Set(language ? (await getVideos(language.slug)).map((v) => v.slug) : []);
  const exists = (slug: string) => approved.has(slug);
  const pickUp = rows.find((r) => !r.watched && r.positionSeconds > 0 && exists(r.videoSlug) && canPlay(r.videoSlug));
  return {
    pickUp: pickUp ? { videoSlug: pickUp.videoSlug, positionSeconds: pickUp.positionSeconds } : null,
    watchedSlugs: rows.filter((r) => r.watched && exists(r.videoSlug)).map((r) => r.videoSlug),
  };
}
