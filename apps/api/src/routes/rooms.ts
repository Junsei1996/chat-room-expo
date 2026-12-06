import express from "express";
import {
  createRoom,
  getRoomById,
  getRoomMessages,
  getRooms,
  joinRoomByCode,
  recordSponsorClick,
} from "../controllers/roomController";
import { asyncHandler } from "../middleware/asyncHandler";
import { authenticateToken } from "../middleware/authMiddleware";

export const roomsRouter = express.Router();

roomsRouter.use(authenticateToken);

roomsRouter.get("/", asyncHandler(getRooms));
roomsRouter.post("/join", asyncHandler(joinRoomByCode));
roomsRouter.get("/:id", asyncHandler(getRoomById));
roomsRouter.get("/:id/messages", asyncHandler(getRoomMessages));
roomsRouter.post("/:id/sponsor-click", asyncHandler(recordSponsorClick));
roomsRouter.post("/", asyncHandler(createRoom));
