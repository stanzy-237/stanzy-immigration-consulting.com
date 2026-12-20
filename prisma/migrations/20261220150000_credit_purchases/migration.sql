-- CreateTable
CREATE TABLE "credit_purchase" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "transactionId" TEXT,
    "checkoutUrl" TEXT,
    "country" TEXT NOT NULL,
    "network" TEXT,
    "networkName" TEXT,
    "phone" TEXT,
    "amount" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "promoCodeId" TEXT,
    "currency" TEXT NOT NULL,
    "fee" DECIMAL(12,2),
    "charged" DECIMAL(12,2),
    "netAmount" DECIMAL(12,2),
    "settledCurrency" TEXT,
    "invoiceNumber" TEXT,
    "status" "ConsultationPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "failureCode" TEXT,
    "checkedAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_purchase_idempotencyKey_key" ON "credit_purchase"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "credit_purchase_transactionId_key" ON "credit_purchase"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "credit_purchase_invoiceNumber_key" ON "credit_purchase"("invoiceNumber");

-- CreateIndex
CREATE INDEX "credit_purchase_accountId_createdAt_idx" ON "credit_purchase"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "credit_purchase_promoCodeId_status_idx" ON "credit_purchase"("promoCodeId", "status");

-- AddForeignKey
ALTER TABLE "credit_purchase" ADD CONSTRAINT "credit_purchase_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_purchase" ADD CONSTRAINT "credit_purchase_packId_fkey" FOREIGN KEY ("packId") REFERENCES "credit_pack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_purchase" ADD CONSTRAINT "credit_purchase_promoCodeId_fkey" FOREIGN KEY ("promoCodeId") REFERENCES "promo_code"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

