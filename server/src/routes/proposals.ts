import { randomBytes } from "node:crypto";
import { Prisma, Proposal } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { followUpSchema, readFollowUp } from "../followUp";
import { authenticateToken, AuthRequest } from "../middleware/auth";
import mediaRoutes from "./media";
import { orderedMedia } from "../letterMedia";

const router = Router();
router.use("/:id/media", mediaRoutes);
router.use(authenticateToken);

const httpsUrl = z.url({ protocol: /^https$/ }).max(2048);
const spotifyUrl = httpsUrl.refine(
  (value) => /^https:\/\/open\.spotify\.com\/(embed\/)?(track|album|playlist|episode|show)\/[\w-]+\/?(\?[^#]*)?$/i.test(value),
  "Enter a link from Open Spotify."
);
const optionalInstant = z.iso.datetime().transform((value) => new Date(value)).nullable().optional();
const scheduleError = "Opening time must be before link expiry.";
const proposalFields = z.object({
  recipientName: z.string().trim().min(1).max(80),
  senderName: z.string().trim().max(80).nullable().optional(),
  intro: z.string().trim().max(1000).nullable().optional(),
  signature: z.string().trim().max(80).nullable().optional(),
  theme: z.enum(["rose", "garden", "golden", "midnight", "cherry-blossom", "red-velvet", "lavender-dream"]).optional(),
  opensAt: optionalInstant,
  expiresAt: optionalInstant,
  notifyOnReply: z.boolean().optional(),
  passcode: z.string().trim().min(6, "Use at least six characters for the passcode.")
    .refine((value) => !bcrypt.truncates(value), "Passcode must be at most 72 bytes.").nullable().optional(),
  question: z.string().trim().min(1).max(250),
  slug: z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letters, numbers, and single hyphens in your link.").optional(),
  icon: z.string().max(20).optional(),
  gifUrl: httpsUrl.nullable().optional(),
  gifProvider: z.string().max(30).optional(),
  spotifyUrl: spotifyUrl.nullable().optional(),
  loveNote: z.string().max(6000).nullable().optional(),
  followUp: followUpSchema.refine(
    (value) => value.type !== "two_options" || (value.option1.trim() && value.option2.trim() && value.option1.trim() !== value.option2.trim()),
    "Enter two different choices."
  ).optional(),
  buttonAnimation: z.enum(["none", "evader", "shrink", "grow", "teleport"]).optional(),
  photos: z.array(httpsUrl).max(10).optional(),
});
const updateFields = proposalFields.partial();
const statusField = z.object({ status: z.enum(["draft", "published", "archived"]) });
const responseSelect = {
  id: true, response: true, answer: true, createdAt: true,
  planDate: true, planTime: true, planActivity: true, planLocation: true, planChoice: true, planTimeZone: true, planStartsAt: true,
} satisfies Prisma.ProposalResponseSelect;
const photosByPosition = { orderBy: { position: "asc" as const } };

function forOwner<T extends Pick<Proposal, "passcodeHash">>({ passcodeHash, ...proposal }: T) {
  return { ...proposal, hasPasscode: Boolean(passcodeHash) };
}

function generateSlug(name: string) {
  const prefix = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15).replace(/^-|-$/g, "");
  return `${prefix || "letter"}-${randomBytes(6).toString("hex")}`;
}

function validationError(res: Response, error: z.ZodError) {
  return res.status(400).json({ error: error.issues[0].message });
}

function writeError(res: Response, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return res.status(409).json({ error: "That link is already in use. Choose a different one." });
    if (error.code === "P2004" && JSON.stringify(error.meta ?? {}).includes("Proposal_opening_before_expiry_check")) {
      return res.status(409).json({ error: scheduleError });
    }
    if (error.code === "P2025") return res.status(404).json({ error: "Proposal not found." });
  }
  throw error;
}

router.get("/", async (req: AuthRequest, res) => {
  const proposals = await prisma.proposal.findMany({
    where: { userId: req.user!.id },
    include: {
      _count: { select: { responses: true, visitors: true } },
      responses: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: responseSelect },
    },
    orderBy: { updatedAt: "desc" },
  });
  return res.json({ proposals: proposals.map(forOwner) });
});

router.post("/", async (req: AuthRequest, res) => {
  const parsed = proposalFields.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const { slug, photos, followUp, loveNote, passcode, ...fields } = parsed.data;
  if (fields.opensAt && fields.expiresAt && fields.opensAt >= fields.expiresAt) {
    return res.status(400).json({ error: scheduleError });
  }
  if (slug && await prisma.proposal.findFirst({ where: { slug: { equals: slug, mode: "insensitive" } }, select: { id: true } })) {
    return res.status(409).json({ error: "That link is already in use. Choose a different one." });
  }
  try {
    const proposal = await prisma.proposal.create({
      data: {
        ...fields, userId: req.user!.id, slug: slug || generateSlug(fields.recipientName),
        passcodeHash: passcode ? await bcrypt.hash(passcode, 12) : null,
        buttonAnimation: fields.buttonAnimation || "none",
        loveNote: followUp ? JSON.stringify(followUp) : loveNote,
        photos: photos ? { create: photos.map((url, position) => ({ url, position })) } : undefined,
      },
      include: { photos: photosByPosition },
    });
    return res.status(201).json({ proposal: forOwner(proposal) });
  } catch (error) {
    return writeError(res, error);
  }
});

router.get("/:id", async (req: AuthRequest, res) => {
  const proposal = await prisma.proposal.findFirst({
    where: { id: String(req.params.id), userId: req.user!.id },
    include: { photos: photosByPosition, media: orderedMedia, _count: { select: { responses: true, visitors: true } } },
  });
  if (!proposal) return res.status(404).json({ error: "Proposal not found." });
  return res.json({ proposal: { ...forOwner(proposal), followUp: readFollowUp(proposal.loveNote) } });
});

router.put("/:id", async (req: AuthRequest, res) => {
  const parsed = updateFields.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const where = { id: String(req.params.id), userId: req.user!.id };
  const existing = await prisma.proposal.findUnique({ where });
  if (!existing) return res.status(404).json({ error: "Proposal not found." });
  const { slug, photos, followUp, loveNote, passcode, ...fields } = parsed.data;
  const opensAt = fields.opensAt === undefined ? existing.opensAt : fields.opensAt;
  const expiresAt = fields.expiresAt === undefined ? existing.expiresAt : fields.expiresAt;
  if (opensAt && expiresAt && opensAt >= expiresAt) return res.status(400).json({ error: scheduleError });
  const changingSlug = !!slug && slug !== existing.slug;
  if (changingSlug && existing.publishedAt) {
    return res.status(409).json({ error: "The link stays fixed once a proposal is published." });
  }
  if (changingSlug && await prisma.proposal.findFirst({
    where: { id: { not: existing.id }, slug: { equals: slug, mode: "insensitive" } }, select: { id: true },
  })) {
    return res.status(409).json({ error: "That link is already in use. Choose a different one." });
  }
  try {
    const proposal = await prisma.proposal.update({
      where: { ...where, ...(changingSlug ? { publishedAt: null } : {}) },
      data: {
        ...fields, slug: changingSlug ? slug : undefined,
        passcodeHash: passcode === undefined ? undefined : passcode === null ? null : await bcrypt.hash(passcode, 12),
        loveNote: followUp ? JSON.stringify(followUp) : loveNote,
        photos: photos ? { deleteMany: {}, create: photos.map((url, position) => ({ url, position })) } : undefined,
      },
      include: { photos: photosByPosition },
    });
    return res.json({ proposal: forOwner(proposal) });
  } catch (error) {
    return writeError(res, error);
  }
});

router.patch("/:id/status", async (req: AuthRequest, res) => {
  const parsed = statusField.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const where = { id: String(req.params.id), userId: req.user!.id };
  const existing = await prisma.proposal.findUnique({ where, select: { publishedAt: true } });
  if (!existing) return res.status(404).json({ error: "Proposal not found." });
  const status = parsed.data.status;
  try {
    const proposal = await prisma.proposal.update({
      where,
      data: {
        published: status === "published",
        publishedAt: status === "published" && !existing.publishedAt ? new Date() : undefined,
        archivedAt: status === "archived" ? new Date() : null,
      },
    });
    return res.json({ proposal: forOwner(proposal) });
  } catch (error) {
    return writeError(res, error);
  }
});

router.delete("/:id", async (req: AuthRequest, res) => {
  const deleted = await prisma.proposal.deleteMany({ where: { id: String(req.params.id), userId: req.user!.id } });
  if (!deleted.count) return res.status(404).json({ error: "Proposal not found." });
  return res.status(204).end();
});

router.get("/:id/responses", async (req: AuthRequest, res) => {
  const proposal = await prisma.proposal.findUnique({
    where: { id: String(req.params.id), userId: req.user!.id },
    select: {
      recipientName: true, question: true, slug: true, published: true, archivedAt: true,
      responses: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: responseSelect },
      visitors: { orderBy: { createdAt: "desc" }, take: 50 },
      _count: { select: { visitors: true } },
    },
  });
  if (!proposal) return res.status(404).json({ error: "Proposal not found." });
  const { responses, visitors, _count, ...proposalInfo } = proposal;
  return res.json({ responses, visitors, visitorCount: _count.visitors, proposalInfo });
});

export default router;
