-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('QUEUED', 'RUNNING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "AnalysisOrigin" AS ENUM ('WEB', 'MCP', 'API', 'WATCH', 'SEED');

-- CreateEnum
CREATE TYPE "ProofLabel" AS ENUM ('OFFICIAL', 'COMMUNITY');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'AGREES', 'DIFFERS', 'FAILED');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('PENDING', 'LISTED', 'REJECTED');

-- CreateTable
CREATE TABLE "Analysis" (
    "id" UUID NOT NULL,
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "skillId" TEXT NOT NULL,
    "skillVersion" TEXT NOT NULL,
    "origin" "AnalysisOrigin" NOT NULL,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'QUEUED',
    "step" TEXT NOT NULL DEFAULT 'queued',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "blockNumber" BIGINT,
    "blockTime" TIMESTAMP(3),
    "result" JSONB,
    "digest" VARCHAR(66),
    "name" TEXT,
    "symbol" TEXT,
    "proxyKind" TEXT,
    "sourceStatus" TEXT,
    "passCount" INTEGER NOT NULL DEFAULT 0,
    "failCount" INTEGER NOT NULL DEFAULT 0,
    "unknownCount" INTEGER NOT NULL DEFAULT 0,
    "naCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "previousId" UUID,

    CONSTRAINT "Analysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Change" (
    "id" UUID NOT NULL,
    "analysisId" UUID NOT NULL,
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "field" TEXT NOT NULL,
    "before" TEXT NOT NULL,
    "after" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Change_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proof" (
    "id" VARCHAR(66) NOT NULL,
    "label" "ProofLabel" NOT NULL,
    "submitter" VARCHAR(42) NOT NULL,
    "target" VARCHAR(42) NOT NULL,
    "targetChainId" INTEGER NOT NULL,
    "inspectedBlock" BIGINT NOT NULL,
    "skillKey" VARCHAR(66) NOT NULL,
    "skillHash" VARCHAR(66) NOT NULL,
    "analyzer" TEXT NOT NULL,
    "sourceHash" VARCHAR(66) NOT NULL,
    "runtimeHash" VARCHAR(66) NOT NULL,
    "resultDigest" VARCHAR(66) NOT NULL,
    "verdicts" BIGINT NOT NULL,
    "txHash" VARCHAR(66) NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,
    "analysisId" UUID,

    CONSTRAINT "Proof_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SkillVersion" (
    "key" VARCHAR(66) NOT NULL,
    "skillId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "contentHash" VARCHAR(66) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "txHash" VARCHAR(66) NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkillVersion_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "txHash" VARCHAR(66) NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "agent" VARCHAR(42) NOT NULL,
    "inputHash" VARCHAR(66) NOT NULL,
    "outputHash" VARCHAR(66) NOT NULL,
    "tool" TEXT NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("txHash","logIndex")
);

-- CreateTable
CREATE TABLE "Cursor" (
    "id" TEXT NOT NULL,
    "block" BIGINT NOT NULL,

    CONSTRAINT "Cursor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityReport" (
    "proofId" VARCHAR(66) NOT NULL,
    "result" JSONB NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "detail" TEXT,
    "analysisId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("proofId")
);

-- CreateTable
CREATE TABLE "Watch" (
    "id" UUID NOT NULL,
    "owner" VARCHAR(42) NOT NULL,
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "skillId" TEXT NOT NULL,
    "intervalMinutes" INTEGER NOT NULL,
    "webhookUrl" TEXT,
    "webhookSecret" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAnalysisId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Watch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" UUID NOT NULL,
    "watchId" UUID NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "statusCode" INTEGER,
    "deliveredAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" UUID NOT NULL,
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "category" TEXT NOT NULL,
    "description" VARCHAR(280) NOT NULL,
    "website" TEXT,
    "submitter" VARCHAR(42) NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "analysisId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceImport" (
    "id" UUID NOT NULL,
    "chainId" INTEGER NOT NULL,
    "address" VARCHAR(42) NOT NULL,
    "repository" TEXT NOT NULL,
    "commit" VARCHAR(40) NOT NULL,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "matched" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "files" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SourceImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NetworkSample" (
    "chainId" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "txCount" INTEGER NOT NULL,
    "gasUsed" BIGINT NOT NULL,
    "baseFeeWei" BIGINT NOT NULL,

    CONSTRAINT "NetworkSample_pkey" PRIMARY KEY ("chainId","blockNumber")
);

-- CreateIndex
CREATE INDEX "Analysis_status_createdAt_idx" ON "Analysis"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Analysis_chainId_address_skillId_createdAt_idx" ON "Analysis"("chainId", "address", "skillId", "createdAt");

-- CreateIndex
CREATE INDEX "Analysis_digest_idx" ON "Analysis"("digest");

-- CreateIndex
CREATE INDEX "Change_createdAt_idx" ON "Change"("createdAt");

-- CreateIndex
CREATE INDEX "Change_chainId_address_idx" ON "Change"("chainId", "address");

-- CreateIndex
CREATE INDEX "Proof_recordedAt_idx" ON "Proof"("recordedAt");

-- CreateIndex
CREATE INDEX "Proof_targetChainId_target_idx" ON "Proof"("targetChainId", "target");

-- CreateIndex
CREATE INDEX "Proof_txHash_idx" ON "Proof"("txHash");

-- CreateIndex
CREATE INDEX "Proof_resultDigest_idx" ON "Proof"("resultDigest");

-- CreateIndex
CREATE INDEX "Receipt_recordedAt_idx" ON "Receipt"("recordedAt");

-- CreateIndex
CREATE INDEX "Watch_active_nextRunAt_idx" ON "Watch"("active", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "Watch_owner_chainId_address_skillId_key" ON "Watch"("owner", "chainId", "address", "skillId");

-- CreateIndex
CREATE INDEX "Delivery_nextAttemptAt_idx" ON "Delivery"("nextAttemptAt");

-- CreateIndex
CREATE INDEX "Listing_status_createdAt_idx" ON "Listing"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_chainId_address_key" ON "Listing"("chainId", "address");

-- CreateIndex
CREATE INDEX "SourceImport_status_createdAt_idx" ON "SourceImport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SourceImport_chainId_address_idx" ON "SourceImport"("chainId", "address");

-- CreateIndex
CREATE INDEX "NetworkSample_chainId_timestamp_idx" ON "NetworkSample"("chainId", "timestamp");

-- AddForeignKey
ALTER TABLE "Analysis" ADD CONSTRAINT "Analysis_previousId_fkey" FOREIGN KEY ("previousId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Change" ADD CONSTRAINT "Change_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proof" ADD CONSTRAINT "Proof_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "Proof"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityReport" ADD CONSTRAINT "CommunityReport_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_watchId_fkey" FOREIGN KEY ("watchId") REFERENCES "Watch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;
