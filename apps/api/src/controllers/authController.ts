import bcrypt from "bcryptjs";
import { Request, Response } from "express";
import { prisma } from "../prisma";
import { effectiveStatus, isLockedOut, lockedOutResponse, signToken } from "../services/access";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    nativeLanguages: user.nativeLanguages,
    learningLanguages: user.learningLanguages,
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

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return res.status(400).json({ error: "Email already exists", code: "EMAIL_EXISTS" });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, password: hashedPassword, ageConfirmedAt: new Date() },
  });

  return res.json({ user: publicUser(user), token: signToken(user) });
}

export async function login(req: Request, res: Response) {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    return res.status(400).json({ error: "Missing required fields", code: "MISSING_FIELDS" });
  }

  const user = await findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(400).json({ error: "Invalid credentials", code: "INVALID_CREDENTIALS" });
  }

  if (isLockedOut(effectiveStatus(user))) {
    return res.status(403).json(lockedOutResponse(user));
  }

  return res.json({ user: publicUser(user), token: signToken(user) });
}
