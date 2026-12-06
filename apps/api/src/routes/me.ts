import express from "express";
import { createExportLink, deleteMe, getMe, getMyStanding, updateMyLanguages } from "../controllers/meController";
import { getMyBlocks } from "../controllers/userController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";

export const meRouter = express.Router();

meRouter.use(authenticateToken);

meRouter.get("/", asyncHandler(getMe));
meRouter.put("/languages", asyncHandler(updateMyLanguages));
meRouter.get("/standing", asyncHandler(getMyStanding));
meRouter.get("/blocks", asyncHandler(getMyBlocks));
meRouter.post("/export", asyncHandler(createExportLink));
meRouter.delete("/", asyncHandler(deleteMe));
