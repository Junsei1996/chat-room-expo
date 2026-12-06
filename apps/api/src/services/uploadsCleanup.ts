import fs from "fs";
import path from "path";
import { UPLOADS_DIR } from "../config";
import { UPLOAD_FILENAME_PATTERN } from "../middleware/uploadMiddleware";
import { prisma } from "../prisma";

/**
 * Deletes uploaded photos that no message (or ad) points at: uploads that were never sent,
 * which can't be tied to an account, so account deletion can't find them. A file must be a
 * day old first, so a photo being uploaded right before its message is sent is never touched.
 */
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = 6 * 60 * 60 * 1000;

const basename = (url: string | null) => {
  if (!url) return null;
  try {
    return path.basename(new URL(url, "http://x").pathname);
  } catch {
    return null;
  }
};

export async function deleteUnreferencedUploads(now = Date.now()) {
  const files = await fs.promises.readdir(UPLOADS_DIR).catch(() => [] as string[]);
  const candidates: string[] = [];
  for (const file of files) {
    if (!UPLOAD_FILENAME_PATTERN.test(file)) continue;
    const stat = await fs.promises.stat(path.join(UPLOADS_DIR, file)).catch(() => null);
    if (stat?.isFile() && now - stat.mtimeMs > MIN_AGE_MS) candidates.push(file);
  }
  if (candidates.length === 0) return 0;

  // Only the candidates are looked up, in batches, so this stays cheap as messages grow.
  const referenced = new Set<string>();
  for (let i = 0; i < candidates.length; i += 500) {
    const batch = candidates.slice(i, i + 500);
    const endsWith = batch.map((file) => `/uploads/${file}`);
    const [messages, ads] = await Promise.all([
      prisma.message.findMany({ where: { OR: endsWith.map((suffix) => ({ image: { endsWith: suffix } })) }, select: { image: true } }),
      prisma.ad.findMany({ where: { OR: endsWith.map((suffix) => ({ imageUrl: { endsWith: suffix } })) }, select: { imageUrl: true } }),
    ]);
    for (const row of messages) referenced.add(basename(row.image) ?? "");
    for (const row of ads) referenced.add(basename(row.imageUrl) ?? "");
  }

  let deleted = 0;
  for (const file of candidates) {
    if (referenced.has(file)) continue;
    await fs.promises.unlink(path.join(UPLOADS_DIR, file)).then(
      () => deleted++,
      () => {},
    );
  }
  return deleted;
}

/** Runs the cleanup shortly after startup, then every 6 hours. */
export function scheduleUploadsCleanup() {
  const run = () =>
    deleteUnreferencedUploads()
      .then((count) => {
        if (count > 0) console.log(`Deleted ${count} unsent upload${count === 1 ? "" : "s"}`);
      })
      .catch((error) => console.error("Uploads cleanup failed", error));
  setTimeout(run, 60_000).unref();
  setInterval(run, INTERVAL_MS).unref();
}
