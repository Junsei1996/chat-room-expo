import express from "express";
import { authenticateToken } from "../middleware/authMiddleware";
import { upload } from "../middleware/uploadMiddleware";
import { canPost } from "../services/access";

export const uploadRouter = express.Router();

uploadRouter.post(
  "/",
  authenticateToken,
  (req, res, next) => {
    if (!canPost(req.user!.status)) {
      return res.status(403).json({ error: "Your account is muted and can't share images right now.", code: "ACCOUNT_MUTED" });
    }
    next();
  },
  upload.single("image"),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "Image upload failed", code: "UPLOAD_FAILED" });
    }

    const url = `${req.protocol}://${req.get("host")}/uploads/${req.file.filename}`;
    return res.json({ url });
  },
);
