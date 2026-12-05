import { Request, Response } from "express";
import { parseLanguageList } from "../languages";
import { MODERATION } from "../config";
import { prisma } from "../prisma";
import { getStanding } from "../services/strikes";
import { publicUser } from "./authController";

export async function getMe(req: Request, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) {
    return res.status(404).json({ error: "Account not found", code: "ACCOUNT_NOT_FOUND" });
  }
  return res.json(publicUser(user));
}

/** Replaces the languages the user speaks and is learning. */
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
    data: { nativeLanguages, learningLanguages },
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
  return res.json({ ...standing, strikeExpiryDays: MODERATION.strikeExpiryDays, strikes });
}
