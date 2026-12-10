import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { levelForHours } from "@/lib/levels/rules";

// The data migration is SQL, so these tests read it: the four old stages keep their names (Hear it L1, Follow it L3,
// Understand it L5, Join in L6), the Egyptian Arabic thresholds are seeded, and learners are placed by hours only.
const sql = readFileSync("prisma/migrations/20261209100000_production_readiness/migration.sql", "utf8");

describe("production readiness migration", () => {
  it("maps old stages to the level of the same name", () => {
    expect(sql).toContain(`CASE "stage" WHEN 'hear-it' THEN 1 WHEN 'follow-it' THEN 3 WHEN 'understand-it' THEN 5 WHEN 'join-in' THEN 6 END`);
    expect(sql).toContain(`CASE "proposedStage" WHEN 'hear-it' THEN 1 WHEN 'follow-it' THEN 3 WHEN 'understand-it' THEN 5 WHEN 'join-in' THEN 6 END`);
  });

  it("seeds the Egyptian Arabic thresholds", () => {
    const rows = [...sql.matchAll(/'ll_arz_(\d)','arabic-egyptian',(\d),(\d+)\)/g)].map((m) => [Number(m[2]), Number(m[3])]);
    expect(rows).toEqual([[1, 0], [2, 40], [3, 120], [4, 240], [5, 480], [6, 800], [7, 1200]]);
  });

  it("places learners by hours against those thresholds, and never touches hours", () => {
    expect(sql).toContain(`lv."minHours" * 3600 <=`);
    expect(sql).not.toMatch(/UPDATE "(WatchSession|ManualTime)"/);
    expect(sql).not.toMatch(/DELETE FROM "(WatchSession|ManualTime)"/);
  });

  it("matches the rule the app uses: 5 h is L1, 39 h is L1, 40 h is L2, 130 h is L3", () => {
    const t = [0, 40, 120, 240, 480, 800, 1200];
    expect([5, 39, 40, 130].map((h) => levelForHours(h, t))).toEqual([1, 1, 2, 3]);
  });

  it("drops the old columns and types only after the backfill", () => {
    expect(sql.indexOf('UPDATE "Video" SET "level"')).toBeLessThan(sql.indexOf('DROP COLUMN "stage"'));
    expect(sql.indexOf('UPDATE "LearnerLanguage" ll SET "level"')).toBeLessThan(sql.indexOf('ALTER TABLE "LearnerLanguage" DROP COLUMN "stage"'));
  });

  it("lets the deletion service remove grant events and keeps level history append-only", () => {
    expect(sql).toContain("app.allow_grant_event_delete");
    expect(sql).toContain('"LanguageLevelChange_append_only"');
  });
});
