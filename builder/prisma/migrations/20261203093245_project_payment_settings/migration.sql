-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('TEST', 'LIVE');

-- CreateTable
CREATE TABLE "ProjectPaymentSettings" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "mode" "PaymentMode" NOT NULL,
    "publicKey" TEXT NOT NULL,
    "secretKeyCiphertext" TEXT NOT NULL,
    "secretKeyLast4" TEXT NOT NULL,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectPaymentSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectPaymentSettings_projectId_key" ON "ProjectPaymentSettings"("projectId");

-- CreateIndex
CREATE INDEX "ProjectPaymentSettings_updatedById_idx" ON "ProjectPaymentSettings"("updatedById");

-- AddForeignKey
ALTER TABLE "ProjectPaymentSettings" ADD CONSTRAINT "ProjectPaymentSettings_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectPaymentSettings" ADD CONSTRAINT "ProjectPaymentSettings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
