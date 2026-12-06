import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import multer from "multer";
import { UPLOADS_DIR } from "./config";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { legalRouter } from "./routes/legal";
import { downloadExport } from "./controllers/meController";
import { asyncHandler } from "./middleware/asyncHandler";
import { meRouter } from "./routes/me";
import { adsRouter, metaRouter } from "./routes/meta";
import { aiRouter } from "./routes/ai";
import { messagesRouter } from "./routes/messages";
import { roomsRouter } from "./routes/rooms";
import { uploadRouter } from "./routes/uploads";
import { usersRouter } from "./routes/users";

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use("/uploads", express.static(UPLOADS_DIR, { dotfiles: "deny", index: false }));
app.use("/api/meta", metaRouter);
app.use("/api/ads", adsRouter);
app.use("/api/auth", authRouter);
app.use("/api/me", meRouter);
app.use("/api/rooms", roomsRouter);
app.use("/api/messages", messagesRouter);
app.use("/api/ai", aiRouter);
app.use("/api/users", usersRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/admin", adminRouter);
// Opened in a browser from the app, so it authenticates with its own short-lived token.
app.get("/api/export/:token", asyncHandler(downloadExport));
app.use("/legal", legalRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Turns upload and unexpected errors into JSON instead of Express's HTML error page.
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof multer.MulterError) {
    const code = error.code === "LIMIT_FILE_SIZE" ? "FILE_TOO_LARGE" : "UPLOAD_FAILED";
    return res.status(400).json({ error: error.message, code });
  }
  if (error instanceof Error && error.message.startsWith("Only JPEG")) {
    return res.status(400).json({ error: error.message, code: "INVALID_IMAGE_TYPE" });
  }
  console.error(error);
  return res.status(500).json({ error: "Something went wrong", code: "SERVER_ERROR" });
});

export default app;
