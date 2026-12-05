import express from "express";
import { getMetadata, recordClick, recordImpression } from "../controllers/metaController";
import { asyncHandler } from "../middleware/asyncHandler";

export const metaRouter = express.Router();
export const adsRouter = express.Router();

metaRouter.get("/", asyncHandler(getMetadata));

adsRouter.post("/:id/impression", asyncHandler(recordImpression));
adsRouter.post("/:id/click", asyncHandler(recordClick));
