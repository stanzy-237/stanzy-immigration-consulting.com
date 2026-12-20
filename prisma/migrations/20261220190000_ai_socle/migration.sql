-- CreateEnum
CREATE TYPE "AiRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- AlterTable
ALTER TABLE "account" ADD COLUMN     "aiConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ai_run" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'RUNNING',
    "credits" INTEGER NOT NULL DEFAULT 0,
    "documentId" TEXT,
    "failureCode" TEXT,
    "latencyMs" INTEGER,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DECIMAL(10,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ai_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_document" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "retouchesUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_import" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "wrappedKey" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "pages" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_import_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_run_accountId_createdAt_idx" ON "ai_run"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_document_accountId_updatedAt_idx" ON "ai_document"("accountId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ai_import_objectKey_key" ON "ai_import"("objectKey");

-- CreateIndex
CREATE INDEX "ai_import_accountId_createdAt_idx" ON "ai_import"("accountId", "createdAt");

-- AddForeignKey
ALTER TABLE "ai_run" ADD CONSTRAINT "ai_run_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_run" ADD CONSTRAINT "ai_run_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ai_document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_document" ADD CONSTRAINT "ai_document_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_import" ADD CONSTRAINT "ai_import_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

