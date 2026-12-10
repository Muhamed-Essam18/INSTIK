// Learner-facing words for hours, the roadmap and Done for today. Short, warm, honest, never shaming.
// Level names only (L1 to L7, "Hear it" to "Live it"). The old internal names never appear here.
import { LEVEL_NAMES, type LevelNumber } from "@/lib/levels/rules";
import { splitHoursMinutes } from "./totals";

/** One line per level, from the approved Progress design. */
export const LEVEL_DESCRIPTIONS: Record<LevelNumber, string> = {
  1: "Sounds and first words.",
  2: "Common words start to stand out.",
  3: "Slow, everyday conversations.",
  4: "Patient speakers on familiar topics.",
  5: "Egyptians speaking at normal speed.",
  6: "Daily conversation feels comfortable.",
  7: "Native-like for practical purposes.",
};

/** The big line on the Roadmap: "12 hours of Egyptian Arabic so far. Nice." */
export function heroHeading(totalSeconds: number, languageName: string): string {
  const { hours } = splitHoursMinutes(totalSeconds);
  if (hours < 1) return "Your first hour is waiting.";
  return `${hours} ${hours === 1 ? "hour" : "hours"} of ${languageName} so far. Nice.`;
}

/** The supporting line under the heading, by level. */
export function heroSupport(level: LevelNumber, languageName: string): string {
  switch (level) {
    case 1:
      return `You're getting used to the sounds of ${languageName}. Every hour counts.`;
    case 2:
      return `Common words in ${languageName} are starting to stand out. Keep listening.`;
    case 3:
      return `You can now follow slow, everyday ${languageName}. That's real.`;
    case 4:
      return `Patient speakers on familiar topics are within reach. Nice.`;
    case 5:
      return `Natural ${languageName} on familiar topics is starting to make sense.`;
    case 6:
      return `You understand a lot of ${languageName}. Speaking comes naturally from here.`;
    case 7:
      return `${languageName} is part of your day now. Enjoy it.`;
  }
}

export const HONEST_NOTE =
  "Only real watching counts: time with a video playing and Instik open. Time outside Instik counts too if you add it.";

/** The estimate line on the current level card. */
export function moreHoursLine(moreHours: number | null, nextLevel: LevelNumber | undefined): string | null {
  if (!nextLevel) return null;
  if (moreHours === null) return null;
  return `About ${moreHours} more ${moreHours === 1 ? "hour" : "hours"} to ${LEVEL_NAMES[nextLevel]} (an estimate)`;
}

/** Shown on the current level when the learner is past the estimate, or no number exists. */
export const PAST_ESTIMATE_LINE = "You're past the estimate. Keep going at your own pace.";
