ALTER TABLE "Proposal"
  ADD COLUMN "signature" TEXT,
  ADD COLUMN "theme" TEXT NOT NULL DEFAULT 'rose';
