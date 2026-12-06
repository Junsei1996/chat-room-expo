import type { Role, UserStatus } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import {
  effectiveStatus,
  findAccount,
  isLockedOut,
  lockedOutResponse,
  verifyToken,
} from "../services/access";
import { deviceBannedResponse, deviceFromRequest, isDeviceBanned, recordDevice } from "../services/devices";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        role: Role;
        status: UserStatus;
        /** The token passed an admin two-factor check. */
        mfa: boolean;
      };
    }
  }
}

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;

  if (!token) {
    return res.status(401).json({ error: "Unauthorized", code: "AUTH_REQUIRED" });
  }

  let userId: string;
  let mfa = false;
  try {
    const payload = verifyToken(token);
    userId = payload.id;
    mfa = payload.mfa === true;
  } catch {
    return res.status(401).json({ error: "Invalid token", code: "INVALID_TOKEN" });
  }

  try {
    // Look the account up on every request so role and status changes apply immediately.
    const account = await findAccount(userId);
    if (!account) {
      return res.status(401).json({ error: "Account not found", code: "ACCOUNT_NOT_FOUND" });
    }

    const status = effectiveStatus(account);
    if (isLockedOut(status)) {
      return res.status(403).json(lockedOutResponse(account));
    }
    const device = deviceFromRequest(req);
    if (await isDeviceBanned(device)) {
      return res.status(403).json(deviceBannedResponse);
    }
    void recordDevice(account.id, device);

    req.user = {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      status,
      mfa,
    };
    next();
  } catch (error) {
    next(error);
  }
}
