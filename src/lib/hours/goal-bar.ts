// What the daily goal bar shows (spec 014). Pure: today's counted seconds and the learner's goal in, words and fill out.
import { DEFAULT_MINUTES } from "@/lib/learner/profile-rules";

export type GoalProgress = {
  /** Whole minutes watched today (rounded down), never above the goal. */
  minutes: number;
  goal: number;
  /** 0 to 1, exact, so the bar can move smoothly between whole minutes. */
  fraction: number;
  done: boolean;
  /** "12 of 20 min", or "20 of 20 min · done for today". */
  text: string;
  /** The same for a screen reader. */
  speech: string;
};

export function goalProgress({ seconds, minutesPerDay }: { seconds: number; minutesPerDay: number | null | undefined }): GoalProgress {
  const goal = typeof minutesPerDay === "number" && Number.isFinite(minutesPerDay) && minutesPerDay > 0 ? Math.floor(minutesPerDay) || DEFAULT_MINUTES : DEFAULT_MINUTES;
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const done = safe >= goal * 60;
  const minutes = Math.min(goal, Math.floor(safe / 60));
  const fraction = Math.min(1, safe / (goal * 60));
  return {
    minutes,
    goal,
    fraction,
    done,
    text: done ? `${goal} of ${goal} min · done for today` : `${minutes} of ${goal} min`,
    speech: done ? `${goal} of ${goal} minutes, done for today` : `${minutes} of ${goal} minutes`,
  };
}

/** Today's seconds from a stored entry: a value that belongs to an earlier day reads as zero (the reset at local midnight). */
export function goalForDay(entry: { day: string; seconds: number } | undefined, nowDay: string): number {
  return entry && entry.day === nowDay ? entry.seconds : 0;
}
