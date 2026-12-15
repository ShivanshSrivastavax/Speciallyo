import { Prisma } from "@prisma/client";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db";
import { readFollowUp } from "../followUp";

const router = Router();
const proposalSelect = {
  id: true, slug: true, published: true, archivedAt: true, loveNote: true,
  recipientName: true, senderName: true, intro: true, question: true, icon: true,
  gifUrl: true, spotifyUrl: true, buttonAnimation: true,
  photos: { select: { url: true }, orderBy: { position: "asc" } },
} satisfies Prisma.ProposalSelect;
const replySchema = z.object({ answer: z.enum(["yes", "not_now"]), submissionKey: z.uuid({ version: "v4" }) });
const planSchema = z.object({
  submissionKey: z.uuid({ version: "v4" }),
  plan: z.discriminatedUnion("type", [
    z.object({ type: z.literal("two_options"), choice: z.string().trim().min(1).max(120) }),
    z.object({
      type: z.literal("date_plan"), date: z.iso.date(),
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      activity: z.string().trim().min(1).max(120), location: z.string().trim().max(250).optional(),
    }),
  ]),
});
const submissionLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many submissions. Please wait before trying again." },
});

async function publishedProposal(db: Prisma.TransactionClient, slug: string) {
  const exact = await db.proposal.findUnique({ where: { slug }, select: proposalSelect });
  const proposal = exact ?? await db.proposal.findFirst({
    where: { slug: { equals: slug, mode: "insensitive" } }, orderBy: { createdAt: "asc" }, select: proposalSelect,
  });
  return proposal?.published && !proposal.archivedAt ? proposal : null;
}

async function writePublic<T>(callback: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(callback, { isolationLevel: "Serializable" });
    } catch (error) {
      if (attempt === 2 || !(error instanceof Prisma.PrismaClientKnownRequestError)
          || !["P2034", "P2002"].includes(error.code)) throw error;
    }
  }
}

router.get("/:slug", async (req, res) => {
  const proposal = await publishedProposal(prisma, String(req.params.slug));
  if (!proposal) return res.status(404).json({ error: "This letter is unavailable." });
  const { id, published, archivedAt, loveNote, ...presentation } = proposal;
  return res.json({ proposal: presentation });
});

router.post("/:slug/respond", submissionLimit, async (req, res) => {
  const input = replySchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Please choose a reply." });
  const { answer, submissionKey } = input.data;
  const result = await writePublic(async (db) => {
    const proposal = await publishedProposal(db, String(req.params.slug));
    if (!proposal) return null;
    const reply = await db.proposalResponse.upsert({
      where: { proposalId_submissionKey: { proposalId: proposal.id, submissionKey } },
      update: {},
      create: { proposalId: proposal.id, submissionKey, answer, response: answer === "yes" ? "Yes" : "Not now" },
      select: { answer: true, createdAt: true },
    });
    const followUp = reply.answer === "yes" ? readFollowUp(proposal.loveNote) : null;
    return { ...reply, followUp };
  });
  if (!result) return res.status(404).json({ error: "This letter is unavailable." });
  if (result.answer !== answer) return res.status(409).json({ error: "This reply has already been saved." });
  return res.json(result);
});

router.put("/:slug/plan", submissionLimit, async (req, res) => {
  const input = planSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Please complete the date plan." });
  const { submissionKey, plan } = input.data;
  const outcome = await writePublic(async (db) => {
    const proposal = await publishedProposal(db, String(req.params.slug));
    if (!proposal) return "missing";
    const followUp = readFollowUp(proposal.loveNote);
    if (followUp.type !== plan.type) return "changed";
    if (plan.type === "two_options" && ![followUp.option1, followUp.option2].includes(plan.choice)) {
      return "changed";
    }
    const updated = await db.proposalResponse.updateMany({
      where: { proposalId: proposal.id, submissionKey, answer: "yes" },
      data: plan.type === "date_plan" ? {
        planDate: plan.date, planTime: plan.time, planActivity: plan.activity,
        planLocation: plan.location || null, planChoice: null,
      } : {
        planChoice: plan.choice, planDate: null, planTime: null, planActivity: null, planLocation: null,
      },
    });
    return updated.count ? "saved" : "missing";
  });
  if (outcome === "changed") return res.status(409).json({ error: "The creator changed the options. Your reply is still saved." });
  if (outcome === "missing") return res.status(404).json({ error: "This reply is unavailable." });
  return res.json({ saved: true });
});

router.post("/:slug/visit", async (req, res) => {
  const saved = await writePublic(async (db) => {
    const proposal = await publishedProposal(db, String(req.params.slug));
    if (!proposal) return false;
    const userAgent = req.get("User-Agent")?.slice(0, 255);
    await db.visitor.create({
      data: { proposalId: proposal.id, device: /Mobi|Android/i.test(userAgent || "") ? "Mobile" : "Desktop" },
    });
    return true;
  });
  if (!saved) return res.status(404).json({ error: "This letter is unavailable." });
  return res.status(204).end();
});

export default router;
