import bcrypt from "bcryptjs";
import { Request, Response } from "express";
import { parseLearningLevels } from "../languages";
import { prisma } from "../prisma";
import { effectiveStatus, isLockedOut, lockedOutResponse, signToken } from "../services/access";
import { deviceBannedResponse, deviceFromRequest, isDeviceBanned, recordDevice } from "../services/devices";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Failed sign-ins per email + IP, so passwords (admin ones especially) can't be guessed quickly.
const LOGIN_FAILURES_ALLOWED = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginFailures = new Map<string, { count: number; resetAt: number }>();

function loginBlocked(key: string) {
  const entry = loginFailures.get(key);
  return !!entry && entry.resetAt > Date.now() && entry.count >= LOGIN_FAILURES_ALLOWED;
}

function recordLoginFailure(key: string) {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || entry.resetAt <= now) loginFailures.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  else entry.count += 1;
}
const PASSWORD_MIN_LENGTH = 6;

// Case-insensitive so accounts created before emails were normalized still match.
function findUserByEmail(email: string) {
  return prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
}

/** The user shape the app receives from auth and /api/me. */
export function publicUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  nativeLanguages: string[];
  learningLanguages: string[];
  learningLevels: unknown;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    nativeLanguages: user.nativeLanguages,
    learningLanguages: user.learningLanguages,
    learningLevels: parseLearningLevels(user.learningLevels, user.learningLanguages),
  };
}

export async function register(req: Request, res: Response) {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!name || !email || !password) {
    return res.status(400).json({ error: "Missing required fields", code: "MISSING_FIELDS" });
  }
  if (req.body?.ageConfirmed !== true) {
    return res.status(400).json({ error: "You must be 18 or older to use this app", code: "AGE_REQUIRED" });
  }
  if (name.length > 60) {
    return res.status(400).json({ error: "Name must be 60 characters or fewer", code: "NAME_TOO_LONG" });
  }
  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address", code: "INVALID_EMAIL" });
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return res
      .status(400)
      .json({ error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`, code: "PASSWORD_TOO_SHORT" });
  }

  const device = deviceFromRequest(req);
  if (await isDeviceBanned(device)) return res.status(403).json(deviceBannedResponse);

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return res.status(400).json({ error: "Email already exists", code: "EMAIL_EXISTS" });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, password: hashedPassword, ageConfirmedAt: new Date() },
  });
  await recordDevice(user.id, device);

  return res.json({ user: publicUser(user), token: signToken(user) });
}

export async function login(req: Request, res: Response) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(400).json({ error: "Missing required fields", code: "MISSING_FIELDS" });
  }

  const attemptKey = `${email}|${req.ip}`;
  if (loginBlocked(attemptKey)) {
    return res.status(429).json({ error: "Too many attempts", code: "TOO_MANY_ATTEMPTS" });
  }

  const user = await findUserByEmail(email);
  // The AI host account has an unusable password, but refuse it explicitly too.
  if (!user || user.isBot || !(await bcrypt.compare(password, user.password))) {
    recordLoginFailure(attemptKey);
    return res.status(400).json({ error: "Invalid credentials", code: "INVALID_CREDENTIALS" });
  }
  loginFailures.delete(attemptKey);

  if (isLockedOut(effectiveStatus(user))) {
    return res.status(403).json(lockedOutResponse(user));
  }
  const device = deviceFromRequest(req);
  if (await isDeviceBanned(device)) return res.status(403).json(deviceBannedResponse);
  await recordDevice(user.id, device);

  return res.json({ user: publicUser(user), token: signToken(user) });
}
