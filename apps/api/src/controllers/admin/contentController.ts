import {
  isLanguageCode,
  type AdInput,
  type AdminAd,
  type AdminAuditEntry,
  type AdminOverview,
  type AdminRoom,
  type AdPlacement,
  type LanguageCode,
  type RoomLevel,
} from "@chatflow/shared";
import type { Ad, AdPlacement as DbPlacement, Prisma } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../../prisma";
import { logAdminAction } from "../../services/audit";
import { getLiveAds, getSettings, invalidateSettings, validateSettings } from "../../services/meta";
import { cursorArgs, pageParams, toPage } from "../../services/paging";
import { onlineCount } from "../../services/presence";

/** GET /api/admin/overview: queue sizes and totals for the dashboard. */
export async function getOverview(_req: Request, res: Response) {
  const now = new Date();
  const [pendingReviews, openReportGroups, users, restrictedUsers, rooms, liveAds] = await Promise.all([
    prisma.reviewRequest.count({ where: { status: "PENDING" } }),
    prisma.flag.groupBy({ by: ["messageId"], where: { status: "OPEN" } }),
    prisma.user.count({ where: { isBot: false } }),
    prisma.user.count({
      where: {
        OR: [
          { status: "BANNED" },
          { status: { in: ["MUTED", "SUSPENDED"] }, OR: [{ statusUntil: null }, { statusUntil: { gt: now } }] },
        ],
      },
    }),
    prisma.room.count({ where: { closedAt: null } }),
    getSettings().then((settings) => (settings.showAds ? getLiveAds().then((ads) => ads.length) : 0)),
  ]);
  const body: AdminOverview = {
    pendingReviews,
    openReports: openReportGroups.length,
    users,
    restrictedUsers,
    rooms,
    liveAds,
  };
  return res.json(body);
}

// Rooms -----------------------------------------------------------------------

/** GET /api/admin/rooms?search=&state=open|closed|all&cursor= */
export async function listRooms(req: Request, res: Response) {
  const search = String(req.query.search ?? "").trim().slice(0, 100);
  const state = String(req.query.state ?? "all");
  const where: Prisma.RoomWhereInput = {
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { code: { equals: search.toUpperCase() } },
          ],
        }
      : {}),
    ...(state === "open" ? { closedAt: null } : state === "closed" ? { closedAt: { not: null } } : {}),
  };
  const page = pageParams(req);
  const rooms = await prisma.room.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(page),
    include: { _count: { select: { messages: true } } },
  });
  const body = toPage(rooms, page.limit, ({ _count, sponsorName, sponsorUrl, ...room }): AdminRoom => ({
    ...room,
    sponsor: sponsorName && sponsorUrl ? { name: sponsorName, url: sponsorUrl } : null,
    baseLanguage: room.baseLanguage as LanguageCode,
    targetLanguage: room.targetLanguage as LanguageCode,
    level: room.level as RoomLevel,
    privacy: room.privacy as AdminRoom["privacy"],
    online: onlineCount(room.id),
    lastMessage: room.lastMessage ?? "",
    lastMessageAt: room.lastMessageAt?.toISOString() ?? null,
    closedAt: room.closedAt?.toISOString() ?? null,
    createdAt: room.createdAt.toISOString(),
    messageCount: _count.messages,
  }));
  return res.json(body);
}

/** PATCH /api/admin/rooms/:id  { name?, description?, privacy?, sponsor?: { name, url } | null, aiHostEnabled? } */
export async function updateRoom(req: Request, res: Response) {
  const id = String(req.params.id);
  const data: Prisma.RoomUpdateInput = {};
  const { name, description, privacy, sponsor, aiHostEnabled } = req.body ?? {};
  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) return invalid(res, "Name must be 1–60 characters");
    data.name = name.trim();
  }
  if (description !== undefined) {
    if (typeof description !== "string" || !description.trim() || description.trim().length > 300) {
      return invalid(res, "Description must be 1–300 characters");
    }
    data.description = description.trim();
  }
  if (privacy !== undefined) {
    if (privacy !== "Public" && privacy !== "Private") return invalid(res, "Privacy must be Public or Private");
    data.privacy = privacy;
  }
  if (aiHostEnabled !== undefined) {
    if (typeof aiHostEnabled !== "boolean") return invalid(res, "aiHostEnabled must be true or false");
    data.aiHostEnabled = aiHostEnabled;
  }
  if (sponsor === null) {
    data.sponsorName = null;
    data.sponsorUrl = null;
  } else if (sponsor !== undefined) {
    const sponsorName = typeof sponsor?.name === "string" ? sponsor.name.trim() : "";
    const sponsorUrl = typeof sponsor?.url === "string" ? sponsor.url.trim() : "";
    if (!sponsorName || sponsorName.length > 60) return invalid(res, "Sponsor name must be 1–60 characters");
    if (!isHttps(sponsorUrl)) return invalid(res, "Sponsor link must be an https URL");
    data.sponsorName = sponsorName;
    data.sponsorUrl = sponsorUrl;
  }

  const exists = await prisma.room.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
  await prisma.room.update({ where: { id }, data });
  await logAdminAction({ adminId: req.user!.id, action: "room.update", targetType: "room", targetId: id, details: data as Prisma.InputJsonValue });
  return res.status(204).end();
}

/** POST /api/admin/rooms/:id/close | reopen. Closed rooms are hidden and read-only. */
export function setRoomClosed(closed: boolean) {
  return async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const exists = await prisma.room.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: "Room not found", code: "ROOM_NOT_FOUND" });
    await prisma.room.update({ where: { id }, data: { closedAt: closed ? new Date() : null } });
    await logAdminAction({
      adminId: req.user!.id,
      action: closed ? "room.close" : "room.reopen",
      targetType: "room",
      targetId: id,
    });
    return res.status(204).end();
  };
}

// Ads -------------------------------------------------------------------------

const TO_DB_PLACEMENT: Record<AdPlacement, DbPlacement> = {
  "rooms-banner": "ROOMS_BANNER",
  "launch-dialog": "LAUNCH_DIALOG",
};
const FROM_DB_PLACEMENT: Record<DbPlacement, AdPlacement> = {
  ROOMS_BANNER: "rooms-banner",
  LAUNCH_DIALOG: "launch-dialog",
};

function invalid(res: Response, message: string) {
  return res.status(400).json({ error: message, code: "INVALID_INPUT" });
}

function isHttps(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Checks a full ad. Returns an error message, or the data to store. */
function validateAd(input: Partial<AdInput>): string | Prisma.AdCreateInput {
  const text = (value: unknown, max: number) =>
    typeof value === "string" && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null;

  const placement = input.placement && TO_DB_PLACEMENT[input.placement];
  if (!placement) return "Choose where the ad appears";
  const advertiser = text(input.advertiser, 80);
  const title = text(input.title, 80);
  const ctaText = text(input.ctaText, 30);
  if (!advertiser || !title || !ctaText) return "Advertiser (80), title (80) and button text (30) are required";
  const body = input.body == null || input.body === "" ? null : text(input.body, 200);
  if (input.body && !body) return "Body text must be 200 characters or fewer";
  if (!isHttps(input.imageUrl) || !isHttps(input.clickUrl)) return "Image and link must be https URLs";

  const startsAt = new Date(String(input.startsAt));
  const endsAt = new Date(String(input.endsAt));
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return "Enter a start and end date";
  if (endsAt <= startsAt) return "The end date must be after the start date";

  const targetLanguages = Array.isArray(input.targetLanguages) ? [...new Set(input.targetLanguages)] : [];
  if (!targetLanguages.every(isLanguageCode)) return "Unknown target language";

  const priority = Number(input.priority ?? 0);
  if (!Number.isInteger(priority) || priority < 0 || priority > 100) return "Priority must be a whole number from 0 to 100";
  const cap = input.maxImpressionsPerDayPerUser;
  if (cap != null && !(Number.isInteger(cap) && cap >= 1 && cap <= 20)) return "Daily limit must be 1–20, or empty";

  return {
    placement,
    advertiser,
    title,
    body,
    imageUrl: String(input.imageUrl),
    ctaText,
    clickUrl: String(input.clickUrl),
    targetLanguages,
    startsAt,
    endsAt,
    priority,
    maxImpressionsPerDayPerUser: cap ?? null,
    active: input.active !== false,
  };
}

function toAdminAd(ad: Ad, stats: { impressions: number; clicks: number }): AdminAd {
  return {
    id: ad.id,
    placement: FROM_DB_PLACEMENT[ad.placement],
    advertiser: ad.advertiser,
    title: ad.title,
    body: ad.body,
    imageUrl: ad.imageUrl,
    ctaText: ad.ctaText,
    clickUrl: ad.clickUrl,
    targetLanguages: ad.targetLanguages,
    startsAt: ad.startsAt.toISOString(),
    endsAt: ad.endsAt.toISOString(),
    priority: ad.priority,
    maxImpressionsPerDayPerUser: ad.maxImpressionsPerDayPerUser,
    active: ad.active,
    createdAt: ad.createdAt.toISOString(),
    stats,
  };
}

/** GET /api/admin/ads: every ad with impression and click totals. */
export async function listAds(_req: Request, res: Response) {
  const [ads, events] = await Promise.all([
    prisma.ad.findMany({ orderBy: [{ active: "desc" }, { endsAt: "desc" }] }),
    prisma.adEvent.groupBy({ by: ["adId", "type"], _count: true }),
  ]);
  const stats = new Map<string, { impressions: number; clicks: number }>();
  for (const row of events) {
    const entry = stats.get(row.adId) ?? { impressions: 0, clicks: 0 };
    if (row.type === "IMPRESSION") entry.impressions = row._count;
    else entry.clicks = row._count;
    stats.set(row.adId, entry);
  }
  return res.json(ads.map((ad) => toAdminAd(ad, stats.get(ad.id) ?? { impressions: 0, clicks: 0 })));
}

/** POST /api/admin/ads */
export async function createAd(req: Request, res: Response) {
  const data = validateAd(req.body ?? {});
  if (typeof data === "string") return invalid(res, data);
  const ad = await prisma.ad.create({ data });
  await logAdminAction({ adminId: req.user!.id, action: "ad.create", targetType: "ad", targetId: ad.id, details: { title: ad.title } });
  return res.status(201).json(toAdminAd(ad, { impressions: 0, clicks: 0 }));
}

/** PATCH /api/admin/ads/:id: partial update (e.g. `{ active: false }` to pause), validated as a whole. */
export async function updateAd(req: Request, res: Response) {
  const id = String(req.params.id);
  const existing = await prisma.ad.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: "Ad not found", code: "AD_NOT_FOUND" });

  const current = toAdminAd(existing, { impressions: 0, clicks: 0 });
  const data = validateAd({ ...current, ...(req.body ?? {}) });
  if (typeof data === "string") return invalid(res, data);
  await prisma.ad.update({ where: { id }, data });
  await logAdminAction({
    adminId: req.user!.id,
    action: "ad.update",
    targetType: "ad",
    targetId: id,
    details: { fields: Object.keys(req.body ?? {}) },
  });
  return res.status(204).end();
}

// Settings and audit ------------------------------------------------------------

/** GET /api/admin/settings: the app settings served by /api/meta. */
export async function getAdminSettings(_req: Request, res: Response) {
  return res.json(await getSettings());
}

/** PUT /api/admin/settings: replaces the settings. Invalid values are refused with the reasons. */
export async function updateSettings(req: Request, res: Response) {
  const result = validateSettings(req.body);
  if ("problems" in result) {
    return res.status(400).json({ error: result.problems.join(". "), code: "INVALID_INPUT" });
  }
  const { settings } = result;
  await prisma.appConfig.upsert({
    where: { id: 1 },
    update: { data: settings },
    create: { id: 1, data: settings },
  });
  invalidateSettings();
  await logAdminAction({ adminId: req.user!.id, action: "settings.update", targetType: "settings", targetId: "1", details: settings });
  return res.json(settings);
}

/** GET /api/admin/audit?targetType=&targetId=&cursor=: admin actions, newest first. */
export async function listAudit(req: Request, res: Response) {
  const targetType = typeof req.query.targetType === "string" ? req.query.targetType : undefined;
  const targetId = typeof req.query.targetId === "string" ? req.query.targetId : undefined;
  const page = pageParams(req);
  const entries = await prisma.adminAction.findMany({
    where: { ...(targetType ? { targetType } : {}), ...(targetId ? { targetId } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(page),
    include: { admin: { select: { id: true, name: true } } },
  });
  const body = toPage(entries, page.limit, (entry): AdminAuditEntry => ({
    id: entry.id,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    details: entry.details,
    createdAt: entry.createdAt.toISOString(),
    admin: entry.admin,
  }));
  return res.json(body);
}
