import express from "express";
import {
  createAd,
  getAdminSettings,
  getOverview,
  listAds,
  listAudit,
  listRooms,
  setRoomClosed,
  updateAd,
  updateRoom,
  updateSettings,
} from "../controllers/admin/contentController";
import { decideReport, decideReview, listReports, listReviews } from "../controllers/admin/moderationController";
import { enableTwoFactor, getTwoFactorStatus, startTwoFactorSetup, verifyTwoFactor } from "../controllers/admin/twoFactorController";
import { getUser, listUsers, revokeStrike, setDeviceBanned, setUserStatus } from "../controllers/admin/usersController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";
import { requireAdmin, requireAdminRole } from "../middleware/requireAdmin";

/** Everything under /api/admin requires a signed-in admin who passed two-factor sign-in. */
export const adminRouter = express.Router();

// Two-factor setup and verification come first: they only need the admin role.
adminRouter.get("/2fa", authenticateToken, requireAdminRole, asyncHandler(getTwoFactorStatus));
adminRouter.post("/2fa/setup", authenticateToken, requireAdminRole, asyncHandler(startTwoFactorSetup));
adminRouter.post("/2fa/enable", authenticateToken, requireAdminRole, asyncHandler(enableTwoFactor));
adminRouter.post("/2fa/verify", authenticateToken, requireAdminRole, asyncHandler(verifyTwoFactor));

adminRouter.use(authenticateToken, requireAdmin);

adminRouter.get("/overview", asyncHandler(getOverview));

adminRouter.get("/reviews", asyncHandler(listReviews));
adminRouter.post("/reviews/:id/approve", asyncHandler(decideReview("approve")));
adminRouter.post("/reviews/:id/reject", asyncHandler(decideReview("reject")));

adminRouter.get("/reports", asyncHandler(listReports));
adminRouter.post("/reports/:messageId", asyncHandler(decideReport));

adminRouter.get("/users", asyncHandler(listUsers));
adminRouter.get("/users/:id", asyncHandler(getUser));
adminRouter.post("/users/:id/status", asyncHandler(setUserStatus));
adminRouter.post("/strikes/:id/revoke", asyncHandler(revokeStrike));
adminRouter.post("/devices/:id/ban", asyncHandler(setDeviceBanned(true)));
adminRouter.post("/devices/:id/unban", asyncHandler(setDeviceBanned(false)));

adminRouter.get("/rooms", asyncHandler(listRooms));
adminRouter.patch("/rooms/:id", asyncHandler(updateRoom));
adminRouter.post("/rooms/:id/close", asyncHandler(setRoomClosed(true)));
adminRouter.post("/rooms/:id/reopen", asyncHandler(setRoomClosed(false)));

adminRouter.get("/ads", asyncHandler(listAds));
adminRouter.post("/ads", asyncHandler(createAd));
adminRouter.patch("/ads/:id", asyncHandler(updateAd));

adminRouter.get("/settings", asyncHandler(getAdminSettings));
adminRouter.put("/settings", asyncHandler(updateSettings));

adminRouter.get("/audit", asyncHandler(listAudit));
