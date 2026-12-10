import type { ThresholdProblem } from "./rules";

/** Plain words for the owner when thresholds are refused. */
export const levelsRefusal = (reason: ThresholdProblem | "unknown-language"): string => {
  switch (reason) {
    case "count":
      return "There must be seven hour values, one for each stage.";
    case "not-integer":
      return "Hours must be whole numbers.";
    case "negative":
      return "Hours can't be negative.";
    case "first-not-zero":
      return "Stage 1 always starts at 0 hours.";
    case "not-increasing":
      return "Each stage must start at more hours than the one before.";
    case "unknown-language":
      return "That language isn't known.";
  }
};

export const levelsSaved = "Saved. Learners see the new estimates straight away.";
