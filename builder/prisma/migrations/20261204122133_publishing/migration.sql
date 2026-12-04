-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- AlterTable
ALTER TABLE "ProjectPhoto" ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ProjectHosting" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "resourceName" TEXT NOT NULL,
    "d1DatabaseId" TEXT,
    "r2BucketCreated" BOOLEAN NOT NULL DEFAULT false,
    "url" TEXT,
    "lastPublishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectHosting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectDeployment" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "status" "DeploymentStatus" NOT NULL DEFAULT 'QUEUED',
    "step" TEXT,
    "url" TEXT,
    "message" TEXT,
    "paymentsOn" BOOLEAN NOT NULL DEFAULT false,
    "startedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ProjectDeployment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectHosting_projectId_key" ON "ProjectHosting"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectHosting_resourceName_key" ON "ProjectHosting"("resourceName");

-- CreateIndex
CREATE INDEX "ProjectDeployment_projectId_createdAt_idx" ON "ProjectDeployment"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ProjectDeployment_status_createdAt_idx" ON "ProjectDeployment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ProjectDeployment_startedById_idx" ON "ProjectDeployment"("startedById");

-- AddForeignKey
ALTER TABLE "ProjectHosting" ADD CONSTRAINT "ProjectHosting_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectDeployment" ADD CONSTRAINT "ProjectDeployment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectDeployment" ADD CONSTRAINT "ProjectDeployment_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One publish at a time per project.
CREATE UNIQUE INDEX "ProjectDeployment_one_active_per_project" ON "ProjectDeployment"("projectId") WHERE "status" IN ('QUEUED', 'RUNNING');
