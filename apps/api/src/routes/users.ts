import express from "express";
import { blockUser, unblockUser } from "../controllers/userController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";

export const usersRouter = express.Router();

usersRouter.use(authenticateToken);

usersRouter.post("/:id/block", asyncHandler(blockUser));
usersRouter.delete("/:id/block", asyncHandler(unblockUser));
