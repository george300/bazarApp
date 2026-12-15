-- CreateEnum
CREATE TYPE "SubscriptionPaymentMethod" AS ENUM ('EFECTIVO', 'TRANSFERENCIA', 'OTRO');

-- AlterTable: suscripción/abonos en Bazar
ALTER TABLE "Bazar"
  ADD COLUMN "subscriptionFee" DECIMAL(12,2) NOT NULL DEFAULT 10,
  ADD COLUMN "subscriptionCurrency" TEXT NOT NULL DEFAULT 'USD',
  ADD COLUMN "subscriptionPaidThrough" DATE,
  ADD COLUMN "subscriptionBalance" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- CreateTable: abonos de la cuota
CREATE TABLE "SubscriptionPayment" (
    "id" TEXT NOT NULL,
    "bazarId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "method" "SubscriptionPaymentMethod" NOT NULL DEFAULT 'TRANSFERENCIA',
    "reference" TEXT,
    "notes" TEXT,
    "balanceAfter" DECIMAL(12,2) NOT NULL,
    "paidThroughAfter" DATE,
    "registeredById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionPayment_bazarId_paidAt_idx" ON "SubscriptionPayment"("bazarId", "paidAt");

-- CreateIndex
CREATE INDEX "SubscriptionPayment_bazarId_paidThroughAfter_idx" ON "SubscriptionPayment"("bazarId", "paidThroughAfter");

-- AddForeignKey
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_bazarId_fkey" FOREIGN KEY ("bazarId") REFERENCES "Bazar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Bazares ya existentes: 30 días de prueba desde la migración para no cortar nadie de golpe.
UPDATE "Bazar"
SET "trialEndsAt" = CURRENT_TIMESTAMP + INTERVAL '30 days'
WHERE "trialEndsAt" IS NULL AND "subscriptionPaidThrough" IS NULL;
