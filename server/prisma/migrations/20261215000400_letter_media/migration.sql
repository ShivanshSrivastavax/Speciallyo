CREATE TABLE "LetterMedia" (
  "id" TEXT NOT NULL,
  "proposalId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  "date" TEXT,
  "mimeType" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  CONSTRAINT "LetterMedia_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LetterMedia_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LetterMedia_proposalId_position_idx" ON "LetterMedia"("proposalId", "position");
