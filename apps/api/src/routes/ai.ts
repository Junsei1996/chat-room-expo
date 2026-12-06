import express from "express";
import { correct } from "../controllers/aiController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";

/** AI learning features that aren't about one message (translate and explain live under /api/messages). */
export const aiRouter = express.Router();

aiRouter.use(authenticateToken);

aiRouter.post("/correct", asyncHandler(correct));
