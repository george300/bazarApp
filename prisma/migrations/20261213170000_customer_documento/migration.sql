-- AlterTable: cédula/RUC del cliente (único por bazar cuando está cargado)
ALTER TABLE "Customer" ADD COLUMN "documentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_bazarId_documentId_key" ON "Customer"("bazarId", "documentId");
