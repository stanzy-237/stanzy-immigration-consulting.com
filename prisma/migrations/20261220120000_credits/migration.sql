-- CreateEnum
CREATE TYPE "CreditEntryKind" AS ENUM ('PURCHASE', 'GIFT', 'SPEND', 'REFUND', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "credit_entry" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "kind" "CreditEntryKind" NOT NULL,
    "action" TEXT,
    "reference" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_action_cost" (
    "action" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_action_cost_pkey" PRIMARY KEY ("action")
);

-- CreateTable
CREATE TABLE "credit_pack" (
    "id" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_pack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "welcomeCredits" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_entry_reference_key" ON "credit_entry"("reference");

-- CreateIndex
CREATE INDEX "credit_entry_accountId_createdAt_idx" ON "credit_entry"("accountId", "createdAt");

-- AddForeignKey
ALTER TABLE "credit_entry" ADD CONSTRAINT "credit_entry_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

