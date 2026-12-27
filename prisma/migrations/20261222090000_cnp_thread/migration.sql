-- CreateEnum
CREATE TYPE "CnpEmployment" AS ENUM ('CURRENT', 'PAST');

-- CreateEnum
CREATE TYPE "CnpMessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateTable
CREATE TABLE "cnp_thread" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "employment" "CnpEmployment",
    "income" BOOLEAN NOT NULL DEFAULT false,
    "english" BOOLEAN NOT NULL DEFAULT false,
    "roundsUsed" INTEGER NOT NULL DEFAULT 0,
    "facts" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cnp_thread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cnp_message" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "role" "CnpMessageRole" NOT NULL,
    "status" "AiRunStatus" NOT NULL DEFAULT 'SUCCEEDED',
    "runId" TEXT,
    "body" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cnp_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cnp_thread_accountId_updatedAt_idx" ON "cnp_thread"("accountId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "cnp_message_runId_key" ON "cnp_message"("runId");

-- CreateIndex
CREATE INDEX "cnp_message_threadId_createdAt_idx" ON "cnp_message"("threadId", "createdAt");

-- AddForeignKey
ALTER TABLE "cnp_thread" ADD CONSTRAINT "cnp_thread_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cnp_message" ADD CONSTRAINT "cnp_message_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "cnp_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

