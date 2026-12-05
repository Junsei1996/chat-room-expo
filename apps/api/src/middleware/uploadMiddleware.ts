import { randomUUID } from "crypto";
import fs from "fs";
import multer from "multer";
import { UPLOADS_DIR } from "../config";

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** Saved image filenames: a UUID plus an extension we chose, never the client's filename. */
export const UPLOAD_FILENAME_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|heic|heif)$/;

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, UPLOADS_DIR);
  },
  filename: (_req, file, callback) => {
    callback(null, `${randomUUID()}.${EXTENSION_BY_MIME[file.mimetype]}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype in EXTENSION_BY_MIME) {
      callback(null, true);
    } else {
      callback(new Error("Only JPEG, PNG, WebP, GIF or HEIC images can be uploaded"));
    }
  },
});
