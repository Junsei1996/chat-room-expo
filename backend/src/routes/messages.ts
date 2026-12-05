import express from "express";
import { flagMessage, requestReview } from "../controllers/messageController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";

export const messagesRouter = express.Router();

messagesRouter.use(authenticateToken);

messagesRouter.post("/:id/review", asyncHandler(requestReview));
messagesRouter.post("/:id/flag", asyncHandler(flagMessage));
