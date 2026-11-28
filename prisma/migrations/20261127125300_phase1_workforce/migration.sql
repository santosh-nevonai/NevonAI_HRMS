-- CreateEnum
CREATE TYPE "LifecycleKind" AS ENUM ('ONBOARDING', 'OFFBOARDING');

-- CreateEnum
CREATE TYPE "ChecklistStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('IN_STOCK', 'ALLOCATED', 'RETURN_DUE', 'RETIRED');

-- AlterTable
ALTER TABLE "employee_documents" ADD COLUMN     "reviewNote" VARCHAR(300);

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "exitDate" DATE,
ADD COLUMN     "exitReason" VARCHAR(300),
ADD COLUMN     "probationEndsOn" DATE;

-- CreateTable
CREATE TABLE "employee_status_changes" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "fromStatus" "EmploymentStatus" NOT NULL,
    "toStatus" "EmploymentStatus" NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "changedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_status_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lifecycle_templates" (
    "id" UUID NOT NULL,
    "kind" "LifecycleKind" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "tasks" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lifecycle_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lifecycle_checklists" (
    "id" UUID NOT NULL,
    "kind" "LifecycleKind" NOT NULL,
    "employeeId" UUID,
    "personName" VARCHAR(120) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "keyDate" DATE NOT NULL,
    "templateId" UUID,
    "status" "ChecklistStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lifecycle_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lifecycle_tasks" (
    "id" UUID NOT NULL,
    "checklistId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "owner" VARCHAR(60) NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneById" UUID,
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "lifecycle_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL,
    "tag" VARCHAR(30) NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "model" VARCHAR(120) NOT NULL,
    "serialNo" VARCHAR(80),
    "status" "AssetStatus" NOT NULL DEFAULT 'IN_STOCK',
    "condition" VARCHAR(40) NOT NULL DEFAULT 'Good',
    "notes" VARCHAR(300) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_assignments" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "assignedOn" DATE NOT NULL,
    "returnedOn" DATE,
    "conditionOnReturn" VARCHAR(40),
    "assignedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employee_status_changes_employeeId_idx" ON "employee_status_changes"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "lifecycle_templates_kind_name_key" ON "lifecycle_templates"("kind", "name");

-- CreateIndex
CREATE INDEX "lifecycle_checklists_kind_status_idx" ON "lifecycle_checklists"("kind", "status");

-- CreateIndex
CREATE INDEX "lifecycle_checklists_employeeId_idx" ON "lifecycle_checklists"("employeeId");

-- CreateIndex
CREATE INDEX "lifecycle_tasks_checklistId_idx" ON "lifecycle_tasks"("checklistId");

-- CreateIndex
CREATE UNIQUE INDEX "assets_tag_key" ON "assets"("tag");

-- CreateIndex
CREATE INDEX "assets_status_idx" ON "assets"("status");

-- CreateIndex
CREATE INDEX "asset_assignments_assetId_idx" ON "asset_assignments"("assetId");

-- CreateIndex
CREATE INDEX "asset_assignments_employeeId_idx" ON "asset_assignments"("employeeId");

-- AddForeignKey
ALTER TABLE "employee_status_changes" ADD CONSTRAINT "employee_status_changes_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_status_changes" ADD CONSTRAINT "employee_status_changes_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifecycle_checklists" ADD CONSTRAINT "lifecycle_checklists_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifecycle_checklists" ADD CONSTRAINT "lifecycle_checklists_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "lifecycle_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifecycle_tasks" ADD CONSTRAINT "lifecycle_tasks_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "lifecycle_checklists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifecycle_tasks" ADD CONSTRAINT "lifecycle_tasks_doneById_fkey" FOREIGN KEY ("doneById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_assignments" ADD CONSTRAINT "asset_assignments_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_assignments" ADD CONSTRAINT "asset_assignments_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_assignments" ADD CONSTRAINT "asset_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
