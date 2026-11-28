import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Constitution II: no streaks, no shaming, no alarm. The daily goal bar's source and copy are scanned like the other hours screens.

const sources = ["src/components/shell/DailyGoalBar.tsx", "src/components/shell/GoalSlot.tsx", "src/lib/hours/goal-bar.ts"];

/** Code and copy without comments, so a note like "nothing about a missed day" in a comment is not mistaken for learner copy. */
const strip = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe.each(sources)("%s", (file) => {
  const text = strip(readFileSync(file, "utf8"));

  it("has no streak, shaming or alarm wording", () => {
    expect(text).not.toMatch(/streak|missed|lost|behind|warning|hurry|don'?t break|only \d+ (min|left)/i);
    expect(text).not.toMatch(/[a-z]!(?!=)/i); // no exclamation marks in copy
  });

  it("has no red, danger or warning colours, and no alert role", () => {
    expect(text).not.toMatch(/\bred\b|bg-red|text-red|danger|warn|coral-text|role="alert"/i);
  });
});
