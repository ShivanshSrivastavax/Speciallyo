ALTER TABLE "Proposal"
  ADD COLUMN "opensAt" TIMESTAMP(3),
  ADD CONSTRAINT "Proposal_opening_before_expiry_check"
    CHECK ("opensAt" IS NULL OR "expiresAt" IS NULL OR "opensAt" < "expiresAt");
