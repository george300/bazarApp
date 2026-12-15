-- AlterTable: cobertura por días (15, 30 o los que se abonen)
ALTER TABLE "Bazar" ADD COLUMN "subscriptionPeriodDays" INTEGER NOT NULL DEFAULT 30;

-- AlterTable: días cubiertos por cada abono
ALTER TABLE "SubscriptionPayment" ADD COLUMN "daysCovered" INTEGER NOT NULL DEFAULT 30;
