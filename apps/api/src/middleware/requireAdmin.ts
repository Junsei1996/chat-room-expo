import { NextFunction, Request, Response } from "express";

/**
 * Lets only admins through. Runs after authenticateToken, which reloads the account
 * on every request, so revoking the role takes effect immediately.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ error: "Admins only", code: "FORBIDDEN" });
  }
  // Admin tools need a token that passed the two-factor check (see routes/admin.ts /2fa).
  if (!req.user.mfa) {
    return res.status(403).json({ error: "Two-factor sign-in required", code: "TWO_FACTOR_REQUIRED" });
  }
  next();
}

/** Admin role only, for the two-factor setup and verification endpoints themselves. */
export function requireAdminRole(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ error: "Admins only", code: "FORBIDDEN" });
  }
  next();
}
