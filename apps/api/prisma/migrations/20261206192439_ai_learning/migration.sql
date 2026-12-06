-- CreateEnum
CREATE TYPE "AiTextKind" AS ENUM ('TRANSLATION', 'EXPLANATION');

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "aiHostEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isBot" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "MessageAiText" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "kind" "AiTextKind" NOT NULL,
    "language" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageAiText_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiUsage" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("userId","day","feature")
);

-- CreateIndex
CREATE UNIQUE INDEX "MessageAiText_messageId_kind_language_key" ON "MessageAiText"("messageId", "kind", "language");

-- AddForeignKey
ALTER TABLE "MessageAiText" ADD CONSTRAINT "MessageAiText_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
