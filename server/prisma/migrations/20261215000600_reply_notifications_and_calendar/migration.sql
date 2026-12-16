ALTER TABLE "Proposal" ADD COLUMN "notifyOnReply" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ProposalResponse" ADD COLUMN "planTimeZone" TEXT, ADD COLUMN "planStartsAt" TIMESTAMP(3);

CREATE TABLE "ReplyNotification" (
  "responseId" TEXT NOT NULL PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tryAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "ReplyNotification_responseId_fkey" FOREIGN KEY ("responseId")
    REFERENCES "ProposalResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ReplyNotification_finishedAt_tryAfter_idx" ON "ReplyNotification"("finishedAt", "tryAfter");
