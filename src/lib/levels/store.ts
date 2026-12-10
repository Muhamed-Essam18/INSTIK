import "server-only";
import { db } from "@/lib/db";
import { getLanguageByCode, isAvailable } from "@/lib/languages";
import type { LevelsStore } from "./service";

export const prismaLevelsStore: LevelsStore = {
  async read(languageCode) {
    const rows = await db().languageLevel.findMany({ where: { languageCode }, orderBy: { level: "asc" }, select: { minHours: true } });
    return rows.length ? rows.map((r) => r.minHours) : null;
  },
  async replace({ languageCode, thresholds, byId, at }) {
    await db().$transaction([
      ...thresholds.map((minHours, i) =>
        db().languageLevel.upsert({
          where: { languageCode_level: { languageCode, level: i + 1 } },
          create: { languageCode, level: i + 1, minHours },
          update: { minHours },
        }),
      ),
      db().languageLevelChange.create({ data: { languageCode, thresholds, byId, at } }),
    ]);
  },
  async lastChange(languageCode) {
    const row = await db().languageLevelChange.findFirst({ where: { languageCode }, orderBy: { at: "desc" } });
    if (!row) return null;
    const by = row.byId ? await db().user.findUnique({ where: { id: row.byId }, select: { name: true, email: true } }) : null;
    return { at: row.at, byName: by?.name ?? by?.email ?? null };
  },
  isAvailable(languageCode) {
    const language = getLanguageByCode(languageCode);
    return language ? isAvailable(language) : false;
  },
};
