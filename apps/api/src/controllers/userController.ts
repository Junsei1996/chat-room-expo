import { Prisma } from "@prisma/client";
import { Request, Response } from "express";
import { prisma } from "../prisma";

/** Hides another user's messages for the current user only. They aren't told. */
export async function blockUser(req: Request, res: Response) {
  const blockerId = req.user!.id;
  const blockedId = String(req.params.id);

  if (blockedId === blockerId) {
    return res.status(400).json({ error: "You can't block yourself", code: "CANNOT_BLOCK_SELF" });
  }
  const target = await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true, isBot: true } });
  if (!target) {
    return res.status(404).json({ error: "User not found", code: "USER_NOT_FOUND" });
  }
  // The AI host is switched off per room or in Settings, not blocked.
  if (target.isBot) {
    return res.status(400).json({ error: "The AI host can't be blocked", code: "CANNOT_ACT_ON_BOT" });
  }

  try {
    await prisma.userBlock.create({ data: { blockerId, blockedId } });
  } catch (error) {
    // Already blocked: blocking again is a no-op.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
  }
  return res.status(204).end();
}

export async function unblockUser(req: Request, res: Response) {
  await prisma.userBlock.deleteMany({
    where: { blockerId: req.user!.id, blockedId: String(req.params.id) },
  });
  return res.status(204).end();
}

/** People the current user has blocked, newest first. */
export async function getMyBlocks(req: Request, res: Response) {
  const blocks = await prisma.userBlock.findMany({
    where: { blockerId: req.user!.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, blocked: { select: { id: true, name: true } } },
  });
  return res.json(
    blocks.map((block) => ({ id: block.blocked.id, name: block.blocked.name, blockedAt: block.createdAt })),
  );
}
