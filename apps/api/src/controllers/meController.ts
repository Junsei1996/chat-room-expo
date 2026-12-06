import bcrypt from "bcryptjs";
import { Request, Response } from "express";
import { parseLanguageList, parseLearningLevels } from "../languages";
import { prisma } from "../prisma";
import { buildAccountExport, deleteAccount } from "../services/account";
import { signExportToken, verifyExportToken } from "../services/access";
import { getModerationPolicy } from "../services/meta";
import { getStanding } from "../services/strikes";
import { getIo } from "../socket";
import { publicUser } from "./authController";

export async function getMe(req: Request, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    return res.status(404).json({ error: "Account not found", code: "ACCOUNT_NOT_FOUND" });
  }
  return res.json(publicUser(user));
}

/** Replaces the languages the user speaks and is learning, and the level in each learning language. */
export async function updateMyLanguages(req: Request, res: Response) {
  const nativeLanguages = parseLanguageList(req.body?.nativeLanguages);
  const learningLanguages = parseLanguageList(req.body?.learningLanguages);

  if (!nativeLanguages || !learningLanguages) {
    return res.status(400).json({ error: "Choose up to 5 supported languages in each list", code: "INVALID_LANGUAGES" });
  }
  if (nativeLanguages.length === 0 || learningLanguages.length === 0) {
    return res.status(400).json({ error: "Choose at least one language you speak and one you're learning", code: "LANGUAGES_REQUIRED" });
  }
  if (learningLanguages.some((code) => nativeLanguages.includes(code))) {
    return res.status(400).json({ error: "A language can't be both one you speak and one you're learning", code: "LANGUAGE_OVERLAP" });
  }

  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      nativeLanguages,
      learningLanguages,
      learningLevels: parseLearningLevels(req.body?.learningLevels, learningLanguages),
    },
  });
  return res.json(publicUser(user));
}

/** Account status, active strikes and strike history, for the Account standing screen. */
export async function getMyStanding(req: Request, res: Response) {
  const userId = req.user!.id;
  const [standing, strikes] = await Promise.all([
    getStanding(userId),
    prisma.strike.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, category: true, weight: true, createdAt: true, expiresAt: true },
    }),
  ]);
  const { strikeExpiryDays } = await getModerationPolicy();
  return res.json({ ...standing, strikeExpiryDays, strikes });
}

// Export links per user per hour, so exports can't be used to hammer the database.
const EXPORTS_PER_HOUR = 5;
const recentExports = new Map<string, number[]>();

/** POST /api/me/export: a 10-minute link that downloads the user's data as JSON. */
export async function createExportLink(req: Request, res: Response) {
  const userId = req.user!.id;
  const now = Date.now();
  const recent = (recentExports.get(userId) ?? []).filter((time) => now - time < 3600_000);
  if (recent.length >= EXPORTS_PER_HOUR) {
    recentExports.set(userId, recent);
    return res.status(429).json({ error: "Too many exports. Try again later.", code: "RATE_LIMITED" });
  }
  recentExports.set(userId, [...recent, now]);

  const token = signExportToken(userId);
  return res.json({ url: `${req.protocol}://${req.get("host")}/api/export/${encodeURIComponent(token)}` });
}

/** GET /api/export/:token: the download itself (no sign-in header, since it opens in a browser). */
export async function downloadExport(req: Request, res: Response) {
  let userId: string;
  try {
    userId = verifyExportToken(String(req.params.token));
  } catch {
    return res
      .status(410)
      .type("text/plain")
      .send("This download link has expired. Open ChatFlow and choose Download my data again.");
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return res.status(404).type("text/plain").send("This account no longer exists.");

  const data = await buildAccountExport(userId);
  res.set("Cache-Control", "no-store");
  res.set("Content-Disposition", `attachment; filename="chatflow-data-${new Date().toISOString().slice(0, 10)}.json"`);
  return res.type("application/json").send(JSON.stringify(data, null, 2));
}

/** DELETE /api/me  { password }: permanently deletes the account after re-checking the password. */
export async function deleteMe(req: Request, res: Response) {
  const userId = req.user!.id;
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: "Account not found", code: "ACCOUNT_NOT_FOUND" });

  if (!password || !(await bcrypt.compare(password, user.password))) {
    return res.status(400).json({ error: "Wrong password", code: "INVALID_CREDENTIALS" });
  }
  // The audit log must keep pointing at real admins.
  if (user.role === "ADMIN") {
    return res.status(403).json({ error: "Remove the admin role before deleting this account", code: "ADMIN_ACCOUNT" });
  }

  await deleteAccount(userId);
  getIo().in(`user:${userId}`).disconnectSockets(true);
  return res.status(204).end();
}
