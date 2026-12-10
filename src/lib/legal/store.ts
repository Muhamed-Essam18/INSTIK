import "server-only";
import { db } from "@/lib/db";
import type { LegalStore } from "./service";

export const prismaLegalStore: LegalStore = {
  async read(kind) {
    const row = await db().legalPage.findUnique({ where: { kind } });
    return row ? { body: row.body, approved: row.approved, updatedAt: row.updatedAt, updatedBy: row.updatedBy } : null;
  },
  async write({ kind, body, approved, byId }) {
    await db().legalPage.upsert({
      where: { kind },
      create: { kind, body, approved, updatedBy: byId },
      update: { body, approved, updatedBy: byId },
    });
  },
};
