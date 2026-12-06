import type { Request } from "express";

/** Reads `?cursor=&limit=` (limit 1–100, default 50). */
export function pageParams(req: Request, defaultLimit = 50) {
  const limit = Math.min(Math.max(Number(req.query.limit) || defaultLimit, 1), 100);
  const cursor = typeof req.query.cursor === "string" && req.query.cursor ? req.query.cursor : undefined;
  return { limit, cursor };
}

/**
 * Prisma arguments for id-cursor paging: fetch one extra row to know whether there's a
 * next page. Use with an orderBy that ends in `id` so the order is stable.
 */
export function cursorArgs({ limit, cursor }: { limit: number; cursor?: string }) {
  return { take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) };
}

/** Trims the extra row and returns the page. */
export function toPage<T extends { id: string }, R>(rows: T[], limit: number, map: (row: T) => R) {
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  return { items: items.map(map), nextCursor: hasMore ? items[items.length - 1].id : null };
}
