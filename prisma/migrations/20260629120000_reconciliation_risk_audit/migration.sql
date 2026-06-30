-- CreateEnum
CREATE TYPE "RiskRuleType" AS ENUM ('MAX_AMOUNT', 'VELOCITY_PER_HOUR');

-- CreateEnum
CREATE TYPE "RiskAction" AS ENUM ('ALLOW', 'BLOCK', 'FLAG');

-- CreateEnum
CREATE TYPE "AuditEventType" AS ENUM ('WEBHOOK_RECEIVED', 'WEBHOOK_PROCESSED', 'WEBHOOK_BLOCKED', 'WEBHOOK_FLAGGED', 'JOURNAL_POSTED', 'RECONCILIATION_RUN');

-- CreateEnum
CREATE TYPE "ReconciliationDiscrepancyType" AS ENUM ('MISSING_JOURNAL', 'MISSING_PROVIDER', 'AMOUNT_MISMATCH');

-- CreateTable
CREATE TABLE "RiskRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "RiskRuleType" NOT NULL,
    "config" JSONB NOT NULL,
    "action" "RiskAction" NOT NULL DEFAULT 'BLOCK',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiskEvaluation" (
    "id" TEXT NOT NULL,
    "providerEventId" TEXT,
    "walletId" TEXT,
    "amount" DECIMAL(19,4),
    "decision" "RiskAction" NOT NULL,
    "rulesTriggered" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RiskEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderSettlement" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'paystack',
    "providerRef" TEXT NOT NULL,
    "journalRef" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "source" TEXT NOT NULL,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReconciliationReport" (
    "id" TEXT NOT NULL,
    "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "matchedCount" INTEGER NOT NULL DEFAULT 0,
    "discrepancyCount" INTEGER NOT NULL DEFAULT 0,
    "report" JSONB NOT NULL,

    CONSTRAINT "ReconciliationReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "eventType" "AuditEventType" NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "walletId" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RiskRule_name_key" ON "RiskRule"("name");

-- CreateIndex
CREATE INDEX "RiskEvaluation_walletId_idx" ON "RiskEvaluation"("walletId");

-- CreateIndex
CREATE INDEX "RiskEvaluation_providerEventId_idx" ON "RiskEvaluation"("providerEventId");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderSettlement_providerRef_key" ON "ProviderSettlement"("providerRef");

-- CreateIndex
CREATE INDEX "ProviderSettlement_journalRef_idx" ON "ProviderSettlement"("journalRef");

-- CreateIndex
CREATE INDEX "ReconciliationReport_runAt_idx" ON "ReconciliationReport"("runAt");

-- CreateIndex
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_eventType_idx" ON "AuditEvent"("eventType");

-- CreateIndex
CREATE INDEX "AuditEvent_walletId_idx" ON "AuditEvent"("walletId");
