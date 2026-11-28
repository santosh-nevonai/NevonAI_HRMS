-- CreateEnum
CREATE TYPE "PayrollRunStatus" AS ENUM ('DRAFT', 'LOCKED', 'COMPUTED', 'REVIEWED', 'APPROVED', 'DISBURSED');

-- CreateEnum
CREATE TYPE "FilingStatus" AS ENUM ('READY', 'FILED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');

-- AlterTable
ALTER TABLE "claims" ADD COLUMN     "paidInPeriod" CHAR(7);

-- CreateTable
CREATE TABLE "statutory_configs" (
    "id" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "rules" JSONB NOT NULL,
    "note" VARCHAR(300) NOT NULL DEFAULT '',
    "createdBy" VARCHAR(160),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "statutory_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_structures" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "grades" TEXT[],
    "department" VARCHAR(120),
    "components" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_compensation" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "structureId" UUID NOT NULL,
    "annualCtc" DECIMAL(14,2) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "createdBy" VARCHAR(160),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_compensation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" UUID NOT NULL,
    "period" CHAR(7) NOT NULL,
    "payDate" DATE NOT NULL,
    "status" "PayrollRunStatus" NOT NULL DEFAULT 'DRAFT',
    "inputs" JSONB,
    "history" JSONB NOT NULL DEFAULT '[]',
    "totals" JSONB,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_run_lines" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "workingDays" INTEGER NOT NULL,
    "unpaidDays" DECIMAL(5,1) NOT NULL,
    "gross" DECIMAL(14,2) NOT NULL,
    "contributions" DECIMAL(14,2) NOT NULL,
    "deductions" DECIMAL(14,2) NOT NULL,
    "net" DECIMAL(14,2) NOT NULL,
    "employerCost" DECIMAL(14,2) NOT NULL,
    "lines" JSONB NOT NULL,
    "components" JSONB NOT NULL,
    "variances" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "payroll_run_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_instalments" (
    "id" UUID NOT NULL,
    "loanId" UUID NOT NULL,
    "runId" UUID,
    "period" CHAR(7) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_instalments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statutory_filings" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "period" CHAR(7) NOT NULL,
    "dueDate" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "employees" INTEGER NOT NULL DEFAULT 0,
    "status" "FilingStatus" NOT NULL DEFAULT 'READY',
    "runId" UUID,
    "challanRef" VARCHAR(60),
    "filedOn" DATE,
    "filedBy" VARCHAR(160),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "statutory_filings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "employeeId" UUID NOT NULL,
    "status" "SettlementStatus" NOT NULL DEFAULT 'DRAFT',
    "lastWorkingDay" DATE NOT NULL,
    "data" JSONB NOT NULL,
    "net" DECIMAL(14,2) NOT NULL,
    "createdBy" VARCHAR(160),
    "approvedBy" VARCHAR(160),
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_clearances" (
    "id" UUID NOT NULL,
    "settlementId" UUID NOT NULL,
    "key" VARCHAR(20) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "note" VARCHAR(300) NOT NULL DEFAULT '',
    "doneBy" VARCHAR(160),
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "settlement_clearances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "statutory_configs_effectiveFrom_idx" ON "statutory_configs"("effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structures_name_key" ON "salary_structures"("name");

-- CreateIndex
CREATE UNIQUE INDEX "employee_compensation_employeeId_effectiveFrom_key" ON "employee_compensation"("employeeId", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_runs_period_key" ON "payroll_runs"("period");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_run_lines_runId_employeeId_key" ON "payroll_run_lines"("runId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "loan_instalments_loanId_period_key" ON "loan_instalments"("loanId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "statutory_filings_code_period_key" ON "statutory_filings"("code", "period");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_employeeId_key" ON "settlements"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_clearances_settlementId_key_key" ON "settlement_clearances"("settlementId", "key");

-- AddForeignKey
ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_compensation" ADD CONSTRAINT "employee_compensation_structureId_fkey" FOREIGN KEY ("structureId") REFERENCES "salary_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_runId_fkey" FOREIGN KEY ("runId") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_instalments" ADD CONSTRAINT "loan_instalments_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_instalments" ADD CONSTRAINT "loan_instalments_runId_fkey" FOREIGN KEY ("runId") REFERENCES "payroll_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "statutory_filings" ADD CONSTRAINT "statutory_filings_runId_fkey" FOREIGN KEY ("runId") REFERENCES "payroll_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_clearances" ADD CONSTRAINT "settlement_clearances_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
