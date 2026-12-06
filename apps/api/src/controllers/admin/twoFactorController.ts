import { Request, Response } from "express";
import { prisma } from "../../prisma";
import { signToken } from "../../services/access";
import { logAdminAction } from "../../services/audit";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  hashRecoveryCode,
  newRecoveryCodes,
  newSecret,
  otpauthUrl,
  verifyTotp,
} from "../../services/twoFactor";

// Failed code attempts per admin: 5 per 15 minutes.
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; resetAt: number }>();

function locked(userId: string) {
  const entry = failures.get(userId);
  return !!entry && entry.resetAt > Date.now() && entry.count >= MAX_FAILURES;
}

function recordFailure(userId: string) {
  const now = Date.now();
  const entry = failures.get(userId);
  if (!entry || entry.resetAt <= now) failures.set(userId, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count += 1;
}

const codeFrom = (body: unknown) => {
  const value = (body as { code?: unknown })?.code;
  return typeof value === "string" ? value : "";
};

/** GET /api/admin/2fa: whether this admin has two-factor sign-in set up. */
export async function getTwoFactorStatus(req: Request, res: Response) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.id },
    select: { twoFactorEnabledAt: true, twoFactorRecoveryHashes: true },
  });
  return res.json({
    enabled: !!user.twoFactorEnabledAt,
    recoveryCodesLeft: user.twoFactorRecoveryHashes.length,
  });
}

/** POST /api/admin/2fa/setup: a new secret to add to an authenticator app (not active until confirmed). */
export async function startTwoFactorSetup(req: Request, res: Response) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (user.twoFactorEnabledAt) {
    return res.status(409).json({ error: "Two-factor sign-in is already on", code: "ALREADY_RESOLVED" });
  }
  const secret = newSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: encryptSecret(secret), twoFactorLastStep: null },
  });
  return res.json({ secret: base32Encode(secret), otpauthUrl: otpauthUrl(secret, user.email) });
}

/** POST /api/admin/2fa/enable { code }: confirms setup; returns recovery codes (shown once) and a verified token. */
export async function enableTwoFactor(req: Request, res: Response) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (user.twoFactorEnabledAt) {
    return res.status(409).json({ error: "Two-factor sign-in is already on", code: "ALREADY_RESOLVED" });
  }
  if (!user.twoFactorSecret) {
    return res.status(400).json({ error: "Start setup first", code: "INVALID_INPUT" });
  }
  if (locked(user.id)) return res.status(429).json({ error: "Too many attempts", code: "TOO_MANY_ATTEMPTS" });

  const step = verifyTotp(decryptSecret(user.twoFactorSecret), codeFrom(req.body), null);
  if (step === null) {
    recordFailure(user.id);
    return res.status(400).json({ error: "That code isn't right", code: "INVALID_TWO_FACTOR_CODE" });
  }

  const { codes, hashes } = newRecoveryCodes();
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabledAt: new Date(), twoFactorRecoveryHashes: hashes, twoFactorLastStep: step },
  });
  failures.delete(user.id);
  await logAdminAction({ adminId: user.id, action: "2fa.enable", targetType: "user", targetId: user.id });
  return res.json({ recoveryCodes: codes, token: signToken(user, { mfa: true }) });
}

/** POST /api/admin/2fa/verify { code } or { recoveryCode }: a verified admin token for this session. */
export async function verifyTwoFactor(req: Request, res: Response) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!user.twoFactorEnabledAt || !user.twoFactorSecret) {
    return res.status(409).json({ error: "Set up two-factor sign-in first", code: "TWO_FACTOR_REQUIRED" });
  }
  if (locked(user.id)) return res.status(429).json({ error: "Too many attempts", code: "TOO_MANY_ATTEMPTS" });

  const recoveryCode = typeof req.body?.recoveryCode === "string" ? req.body.recoveryCode : "";
  if (recoveryCode) {
    const hash = hashRecoveryCode(recoveryCode);
    if (!user.twoFactorRecoveryHashes.includes(hash)) {
      recordFailure(user.id);
      return res.status(400).json({ error: "That recovery code isn't valid", code: "INVALID_TWO_FACTOR_CODE" });
    }
    // Each recovery code works once.
    const remaining = user.twoFactorRecoveryHashes.filter((item) => item !== hash);
    await prisma.user.update({ where: { id: user.id }, data: { twoFactorRecoveryHashes: remaining } });
    await logAdminAction({ adminId: user.id, action: "2fa.recovery-code", targetType: "user", targetId: user.id });
    failures.delete(user.id);
    return res.json({ token: signToken(user, { mfa: true }), recoveryCodesLeft: remaining.length });
  }

  const step = verifyTotp(decryptSecret(user.twoFactorSecret), codeFrom(req.body), user.twoFactorLastStep);
  if (step === null) {
    recordFailure(user.id);
    return res.status(400).json({ error: "That code isn't right", code: "INVALID_TWO_FACTOR_CODE" });
  }
  await prisma.user.update({ where: { id: user.id }, data: { twoFactorLastStep: step } });
  failures.delete(user.id);
  return res.json({ token: signToken(user, { mfa: true }), recoveryCodesLeft: user.twoFactorRecoveryHashes.length });
}
