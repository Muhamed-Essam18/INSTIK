// Level rules (spec 017). Pure. Seven levels per language, with hour thresholds that the owner edits.
// Thresholds are estimates and are always shown as such. Names are the learner-facing level names.

export const LEVEL_COUNT = 7;
export const LEVELS_ALL = [1, 2, 3, 4, 5, 6, 7] as const;
export type LevelNumber = (typeof LEVELS_ALL)[number];

export const LEVEL_NAMES: Record<LevelNumber, string> = {
  1: "Hear it",
  2: "Catch it",
  3: "Follow it",
  4: "Get it",
  5: "Understand it",
  6: "Join in",
  7: "Live it",
};

/** Minimum hours for L1 to L7, in order. */
export type Thresholds = readonly number[];

export const isLevelNumber = (value: unknown): value is LevelNumber =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= LEVEL_COUNT;

export const levelName = (level: LevelNumber): string => LEVEL_NAMES[level];
/** "3. Follow it": the number and name as the designs show them in menus. */
export const levelLabel = (level: LevelNumber): string => `${level}. ${LEVEL_NAMES[level]}`;

export type ThresholdProblem = "count" | "not-integer" | "negative" | "first-not-zero" | "not-increasing";

/** Seven whole, non-negative hours; L1 is 0; each level needs more hours than the one before. */
export function validateThresholds(values: readonly unknown[]): { ok: true; thresholds: number[] } | { ok: false; problem: ThresholdProblem } {
  if (values.length !== LEVEL_COUNT) return { ok: false, problem: "count" };
  if (!values.every((v) => typeof v === "number" && Number.isInteger(v))) return { ok: false, problem: "not-integer" };
  const nums = values as number[];
  if (nums.some((v) => v < 0)) return { ok: false, problem: "negative" };
  if (nums[0] !== 0) return { ok: false, problem: "first-not-zero" };
  for (let i = 1; i < nums.length; i++) if (nums[i] <= nums[i - 1]) return { ok: false, problem: "not-increasing" };
  return { ok: true, thresholds: [...nums] };
}

/** The level that `totalHours` reaches: the highest level whose threshold has been met. */
export function levelForHours(totalHours: number, thresholds: Thresholds): LevelNumber {
  let level = 1;
  for (let i = 0; i < thresholds.length && i < LEVEL_COUNT; i++) if (totalHours >= thresholds[i]) level = i + 1;
  return level as LevelNumber;
}

/** Forward only: a learner is never moved back, even if the owner raises a threshold. */
export function advanceLevel(current: LevelNumber, totalHours: number, thresholds: Thresholds): LevelNumber {
  const reached = levelForHours(totalHours, thresholds);
  return reached > current ? reached : current;
}

export const nextLevel = (level: LevelNumber): LevelNumber | undefined => (level < LEVEL_COUNT ? ((level + 1) as LevelNumber) : undefined);

/** Progress through `level`, 0 to 1, from its own threshold to the next one. 1 for the last level. */
export function levelProgress(level: LevelNumber, totalHours: number, thresholds: Thresholds): number {
  const next = nextLevel(level);
  if (next === undefined) return 1;
  const from = thresholds[level - 1];
  const to = thresholds[next - 1];
  if (from === undefined || to === undefined || to <= from) return 0;
  if (!(totalHours > from)) return 0;
  return Math.min(1, (totalHours - from) / (to - from));
}

/** Whole hours still to go to the next level, rounded up; null on the last level or when the next threshold is already met. */
export function hoursToNext(level: LevelNumber, totalHours: number, thresholds: Thresholds): number | null {
  const next = nextLevel(level);
  if (next === undefined) return null;
  const to = thresholds[next - 1];
  if (to === undefined || totalHours >= to) return null;
  return Math.max(1, Math.ceil(to - totalHours));
}

export type LevelState = "done" | "here" | "next" | "later";

export function levelStates(current: LevelNumber): Array<{ level: LevelNumber; state: LevelState }> {
  return LEVELS_ALL.map((level) => ({
    level,
    state: level < current ? "done" : level === current ? "here" : level === current + 1 ? "next" : "later",
  }));
}

/** What a learner says they know in onboarding, and the level each answer starts them at. */
export const SELF_LEVELS = [
  { id: "none", level: 1 },
  { id: "few", level: 2 },
  { id: "slow", level: 3 },
  { id: "most", level: 4 },
  { id: "normal", level: 5 },
] as const satisfies ReadonlyArray<{ id: string; level: LevelNumber }>;
export type SelfLevel = (typeof SELF_LEVELS)[number]["id"];
