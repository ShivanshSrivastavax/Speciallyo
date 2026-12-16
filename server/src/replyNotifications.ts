import { config } from "./config";
import { prisma } from "./db";

const retryWindow = 23 * 60 * 60_000;

type Notice = { key: string; email: string; dashboardUrl: string };

async function sendReplyEmail({ key, email, dashboardUrl }: Notice) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.replyEmailApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      from: config.replyEmailFrom,
      to: [email],
      subject: "New Speciallyo reply",
      text: `A reply is ready to view in your dashboard.\n\n${dashboardUrl}`,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Reply email request failed with status ${response.status}`);
}

export async function deliverReplyNotifications(send = sendReplyEmail) {
  const now = new Date();
  await prisma.replyNotification.updateMany({
    where: { finishedAt: null, createdAt: { lte: new Date(now.getTime() - retryWindow) } },
    data: { finishedAt: now },
  });
  const jobs = await prisma.replyNotification.findMany({
    where: { finishedAt: null, tryAfter: { lte: now } },
    orderBy: { tryAfter: "asc" }, take: 10, select: { responseId: true, tryAfter: true },
  });
  for (const { responseId, tryAfter } of jobs) {
    const claimed = await prisma.replyNotification.updateMany({
      where: { responseId, tryAfter, finishedAt: null },
      data: { tryAfter: new Date(Date.now() + 2 * 60_000) },
    });
    if (!claimed.count) continue;
    const reply = await prisma.proposalResponse.findUnique({
      where: { id: responseId },
      select: { proposal: { select: { id: true, notifyOnReply: true, user: { select: { email: true } } } } },
    });
    if (!reply) continue;
    try {
      if (reply.proposal.notifyOnReply) {
        await send({
          key: `reply/${responseId}`, email: reply.proposal.user.email,
          dashboardUrl: new URL(`/responses/${reply.proposal.id}`, config.clientOrigin).href,
        });
      }
      await prisma.replyNotification.updateMany({ where: { responseId }, data: { finishedAt: new Date() } });
    } catch {
      console.error("Reply email will be retried.");
    }
  }
}

export function startReplyNotifications(): (() => Promise<void>) | undefined {
  if (!config.replyEmailApiKey || !config.replyEmailFrom) return;
  let running: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (running) return;
    running = deliverReplyNotifications().catch(() => {
      console.error("Could not process reply notifications.");
    }).finally(() => {
      running = undefined;
    });
  }, 30_000).unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
