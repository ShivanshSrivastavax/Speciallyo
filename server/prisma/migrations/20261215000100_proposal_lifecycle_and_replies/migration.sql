ALTER TABLE "User"
  ADD COLUMN "passwordResetTokenHash" TEXT,
  ADD COLUMN "passwordResetExpiresAt" TIMESTAMP(3),
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "User_passwordResetTokenHash_key" ON "User"("passwordResetTokenHash");

ALTER TABLE "Proposal"
  ADD COLUMN "senderName" TEXT,
  ADD COLUMN "intro" TEXT,
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "archivedAt" TIMESTAMP(3),
  ALTER COLUMN "published" SET DEFAULT false;

UPDATE "Proposal" SET "publishedAt" = "createdAt" WHERE "published" IS TRUE;

ALTER TABLE "ProposalResponse"
  ADD COLUMN "answer" TEXT,
  ADD COLUMN "submissionKey" TEXT,
  ADD COLUMN "planDate" TEXT,
  ADD COLUMN "planTime" TEXT,
  ADD COLUMN "planActivity" TEXT,
  ADD COLUMN "planLocation" TEXT,
  ADD COLUMN "planChoice" TEXT;

CREATE UNIQUE INDEX "ProposalResponse_proposalId_submissionKey_key"
  ON "ProposalResponse"("proposalId", "submissionKey");
