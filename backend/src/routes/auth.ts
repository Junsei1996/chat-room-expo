import express from "express";
import { login, register } from "../controllers/authController";
import { asyncHandler } from "../middleware/asyncHandler";

export const authRouter = express.Router();

authRouter.post("/register", asyncHandler(register));
authRouter.post("/login", asyncHandler(login));
