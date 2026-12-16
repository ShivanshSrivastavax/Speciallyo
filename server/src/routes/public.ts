import { Prisma } from "@prisma/client";
import { createHmac } from "node:crypto";
import { NextFunction, Request, Response, Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db";
import { readFollowUp } from "../followUp";
import { config } from "../config";
import { orderedMedia, sendLetterMedia } from "../letterMedia";

const router = Router();
const proposalSelect = {
  id: true, slug: true, published: true, archivedAt: true, opensAt: true, expiresAt: true, passcodeHash: true, loveNote: true, notifyOnReply: true,
  recipientName: true, senderName: true, intro: true, signature: true, theme: true, question: true, icon: true,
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
      calendar: z.object({ timeZone: z.string().min(1).max(80), startsAt: z.iso.datetime() }).optional(),
    }),
  ]),
});
const submissionLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many submissions. Please wait before trying again." },
});
const unlockLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: "Too many attempts. Please wait before trying again." },
});
const accessAudience = "speciallyo-letter";

class LetterAccessError extends Error {
  constructor(readonly status: number, readonly code: string, message: string,
    readonly timing?: { opensAt: Date; serverTime: Date }) {
    super(message);
  }
}

async function publishedProposal(db: Prisma.TransactionClient, slug: string) {
  const exact = await db.proposal.findUnique({ where: { slug }, select: proposalSelect });
  const proposal = exact ?? await db.proposal.findFirst({
    where: { slug: { equals: slug, mode: "insensitive" } }, orderBy: { createdAt: "asc" }, select: proposalSelect,
  });
  const now = new Date();
  if (!proposal?.published || proposal.archivedAt || (proposal.expiresAt && proposal.expiresAt <= now)) {
    throw new LetterAccessError(404, "unavailable", "This letter is unavailable.");
  }
  if (proposal.opensAt && proposal.opensAt > now) {
    throw new LetterAccessError(423, "scheduled", "This letter opens later.", { opensAt: proposal.opensAt, serverTime: now });
  }
  return proposal;
}

function accessVersion(passcodeHash: string) {
  return createHmac("sha256", config.jwtSecret).update("letter-access:").update(passcodeHash).digest("hex");
}

async function accessibleProposal(db: Prisma.TransactionClient, req: Request) {
  const proposal = await publishedProposal(db, String(req.params.slug));
  if (!proposal.passcodeHash) return proposal;
  const token = req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (token) {
    try {
      const claims = jwt.verify(token, config.jwtSecret, {
        algorithms: ["HS256"], audience: accessAudience, subject: proposal.id,
      });
      if (typeof claims !== "string" && claims.version === accessVersion(proposal.passcodeHash)) return proposal;
    } catch {
      // A fresh unlock is required after token expiry or invalidation.
    }
  }
  throw new LetterAccessError(403, "passcode_required", "Enter the passcode to open this letter.");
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
  const presentation = await prisma.$transaction(async (db) => {
    const { id, published, archivedAt, opensAt, expiresAt, passcodeHash, loveNote, notifyOnReply, ...proposal } = await accessibleProposal(db, req);
    const media = await db.letterMedia.findMany({ where: { proposalId: id }, ...orderedMedia });
    return { ...proposal, media };
  }, { isolationLevel: "RepeatableRead" });
  return res.json({ proposal: presentation });
});

router.get("/:slug/media/:mediaId", async (req, res) => {
  const media = await prisma.$transaction(async (db) => {
    const { id } = await accessibleProposal(db, req);
    return db.letterMedia.findFirst({
      where: { id: String(req.params.mediaId), proposalId: id },
      select: { bytes: true, mimeType: true },
    });
  }, { isolationLevel: "RepeatableRead" });
  return media ? sendLetterMedia(res, media) : res.status(404).json({ error: "Media unavailable." });
});

router.post("/:slug/unlock", unlockLimit, async (req, res) => {
  const input = z.string().trim().min(1).refine((value) => !bcrypt.truncates(value)).safeParse(req.body?.passcode);
  if (!input.success) return res.status(400).json({ error: "Enter a valid passcode." });
  const proposal = await publishedProposal(prisma, String(req.params.slug));
  if (!proposal.passcodeHash) return res.json({ token: null });
  if (!await bcrypt.compare(input.data, proposal.passcodeHash)) {
    return res.status(403).json({ error: "That passcode didn’t match." });
  }
  const token = jwt.sign({ version: accessVersion(proposal.passcodeHash) }, config.jwtSecret, {
    algorithm: "HS256", audience: accessAudience, subject: proposal.id, expiresIn: "1h",
  });
  return res.json({ token });
});

router.post("/:slug/respond", submissionLimit, async (req, res) => {
  const input = replySchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Please choose a reply." });
  const { answer, submissionKey } = input.data;
  const result = await writePublic(async (db) => {
    const proposal = await accessibleProposal(db, req);
    const select = { answer: true, createdAt: true } as const;
    const existing = await db.proposalResponse.findUnique({
      where: { proposalId_submissionKey: { proposalId: proposal.id, submissionKey } },
      select,
    });
    const reply = existing ?? await db.proposalResponse.create({
      data: {
        proposalId: proposal.id, submissionKey, answer, response: answer === "yes" ? "Yes" : "Not now",
        notification: proposal.notifyOnReply ? { create: {} } : undefined,
      },
      select,
    });
    const followUp = reply.answer === "yes" ? readFollowUp(proposal.loveNote) : null;
    return { ...reply, followUp };
  });
  if (result.answer !== answer) return res.status(409).json({ error: "This reply has already been saved." });
  return res.json(result);
});

router.put("/:slug/plan", submissionLimit, async (req, res) => {
  const input = planSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Please complete the date plan." });
  const { submissionKey, plan } = input.data;
  const calendar = plan.type === "date_plan" ? plan.calendar : undefined;
  if (calendar && plan.type === "date_plan") {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: calendar.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      }).formatToParts(new Date(calendar.startsAt));
      const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
      if (`${values.year}-${values.month}-${values.day}` !== plan.date || `${values.hour}:${values.minute}` !== plan.time) {
        return res.status(400).json({ error: "The plan time must match the selected time zone." });
      }
    } catch {
      return res.status(400).json({ error: "Choose a valid time zone for the date plan." });
    }
  }
  const outcome = await writePublic(async (db) => {
    const proposal = await accessibleProposal(db, req);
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
        planTimeZone: calendar?.timeZone ?? null, planStartsAt: calendar ? new Date(calendar.startsAt) : null,
      } : {
        planChoice: plan.choice, planDate: null, planTime: null, planActivity: null, planLocation: null,
        planTimeZone: null, planStartsAt: null,
      },
    });
    if (!updated.count) return "missing";
    const reply = await db.proposalResponse.findUniqueOrThrow({
      where: { proposalId_submissionKey: { proposalId: proposal.id, submissionKey } },
      select: { id: true },
    });
    return { eventId: reply.id };
  });
  if (outcome === "changed") return res.status(409).json({ error: "The creator changed the options. Your reply is still saved." });
  if (outcome === "missing") return res.status(404).json({ error: "This reply is unavailable." });
  return res.json({
    saved: true,
    calendar: calendar && plan.type === "date_plan" ? {
      ...calendar, eventId: outcome.eventId, activity: plan.activity, location: plan.location,
    } : null,
  });
});

router.post("/:slug/visit", async (req, res) => {
  await writePublic(async (db) => {
    const proposal = await accessibleProposal(db, req);
    const userAgent = req.get("User-Agent")?.slice(0, 255);
    await db.visitor.create({
      data: { proposalId: proposal.id, device: /Mobi|Android/i.test(userAgent || "") ? "Mobile" : "Desktop" },
    });
  });
  return res.status(204).end();
});

router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (error instanceof LetterAccessError) {
    res.status(error.status).json({ code: error.code, error: error.message, ...error.timing });
    return;
  }
  next(error);
});

export default router;
