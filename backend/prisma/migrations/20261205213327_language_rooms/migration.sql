/*
  Warnings:

  - You are about to drop the column `category` on the `Room` table. All the data in the column will be lost.
  - Added the required column `baseLanguage` to the `Room` table without a default value. This is not possible if the table is not empty.
  - Added the required column `targetLanguage` to the `Room` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "RoomLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'MIXED');

-- AlterTable
ALTER TABLE "Room" DROP COLUMN "category",
ADD COLUMN     "baseLanguage" TEXT NOT NULL,
ADD COLUMN     "level" "RoomLevel" NOT NULL DEFAULT 'MIXED',
ADD COLUMN     "targetLanguage" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "ageConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "learningLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "nativeLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "Room_baseLanguage_targetLanguage_idx" ON "Room"("baseLanguage", "targetLanguage");
