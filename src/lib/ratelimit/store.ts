import "server-only";
import { db } from "@/lib/db";
import type { RateStore } from "./limiter";

export const prismaRateStore: RateStore = {
  async window(key, action, since) {
    const where = { key, action, createdAt: { gte: since } };
    const [count, first] = await Promise.all([
      db().rateLimitHit.count({ where }),
      db().rateLimitHit.findFirst({ where, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ]);
    return { count, oldest: first?.createdAt ?? null };
  },
  async record(key, action) {
    await db().rateLimitHit.create({ data: { key, action } });
  },
  async prune(before) {
    await db().rateLimitHit.deleteMany({ where: { createdAt: { lt: before } } });
  },
};
