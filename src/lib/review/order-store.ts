import "server-only";
import { db } from "@/lib/db";
import type { OrderStore } from "./order";

const liveWhere = (languageCode: string, level: number) => ({ languageCode, level, status: "APPROVED" as const, deletedAt: null });

export const prismaOrderStore: OrderStore = {
  async live(languageCode, level) {
    return db().video.findMany({
      where: liveWhere(languageCode, level),
      orderBy: [{ levelOrder: "asc" }, { id: "asc" }],
      select: { id: true, title: true, slug: true },
    });
  },
  async write(languageCode, level, orderedIds) {
    await db().$transaction(
      orderedIds.map((id, position) => db().video.updateMany({ where: { id, ...liveWhere(languageCode, level) }, data: { levelOrder: position } })),
    );
  },
};
