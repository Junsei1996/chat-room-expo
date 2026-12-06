/*
  Warnings:

  - You are about to drop the column `lastActive` on the `Room` table. All the data in the column will be lost.
  - You are about to drop the column `online` on the `Room` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Room" DROP COLUMN "lastActive",
DROP COLUMN "online",
ADD COLUMN     "lastMessageAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Room_lastMessageAt_idx" ON "Room"("lastMessageAt");

-- Backfill: the newest visible message in each room.
UPDATE "Room" r
SET "lastMessageAt" = m."latest"
FROM (
  SELECT "roomId", MAX("createdAt") AS "latest"
  FROM "Message"
  WHERE "status" = 'SENT'
  GROUP BY "roomId"
) m
WHERE m."roomId" = r."id";

-- The English placeholder preview new rooms used to get; the app now shows the description instead.
UPDATE "Room" SET "lastMessage" = NULL WHERE "lastMessage" = 'Room created and ready to join.';
