import { Router } from "express";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "../db";
import { orderedMedia, sendLetterMedia } from "../letterMedia";
import { authenticateToken, AuthRequest } from "../middleware/auth";



const router = Router({ mergeParams: true });
router.use(authenticateToken);
const upload = multer({ limits: { fileSize: 3 * 1024 * 1024, files: 6, fields: 1, fieldSize: 16_384 } }).array("files", 6);
const manifest = z.array(z.object({
  id: z.uuid().optional(),
  fileIndex: z.number().int().min(0).max(5).optional(),
  kind: z.enum(["photo", "voice"]),
  text: z.string().trim().min(1).max(2000),
  date: z.iso.date().nullable().optional(),
}).refine(({ id, fileIndex }) => Boolean(id) !== (fileIndex !== undefined))).max(6)
  .refine((items) => items.filter(({ kind }) => kind === "photo").length <= 5 && items.filter(({ kind }) => kind === "voice").length <= 1)
  .refine((items) => new Set(items.map(({ id, fileIndex }) => id ?? fileIndex)).size === items.length);

function audioType(bytes: Buffer) {
  if (bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "audio/webm";
  if (bytes.toString("ascii", 4, 8) === "ftyp") return "audio/mp4";
  if (bytes.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  if (bytes.toString("ascii", 0, 3) === "ID3" || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
}

router.get("/:mediaId", async (req: AuthRequest, res) => {
  const media = await prisma.letterMedia.findFirst({
    where: { id: String(req.params.mediaId), proposal: { id: String(req.params.id), userId: req.user!.id } },
    select: { bytes: true, mimeType: true },
  });
  return media ? sendLetterMedia(res, media) : res.status(404).json({ error: "Media unavailable." });
});

router.put("/", async (req: AuthRequest, res, next) => {
  const where = { id: String(req.params.id), userId: req.user!.id };
  if (!await prisma.proposal.findUnique({ where, select: { id: true } })) {
    return res.status(404).json({ error: "Proposal not found." });
  }
  upload(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      res.status(400).json({ error: "Upload up to six media files, each at most 3 MB." });
    } else {
      next(error);
    }
  });
}, async (req: AuthRequest, res) => {
  const where = { id: String(req.params.id), userId: req.user!.id };
  const files = req.files as Express.Multer.File[];
  const parsed = z.string().transform((value, ctx) => {
    try { return JSON.parse(value) as unknown; }
    catch { ctx.addIssue({ code: "custom", message: "Invalid media list." }); return z.NEVER; }
  }).pipe(manifest).safeParse(req.body?.manifest);
  if (!parsed.success || !files || parsed.data.filter((item) => item.fileIndex !== undefined).length !== files.length) {
    return res.status(400).json({ error: "Add captions and a voice transcript, and include at most five photos and one voice note." });
  }

  const items: Array<Omit<z.infer<typeof manifest>[number], "fileIndex"> & {
    upload: { bytes: Buffer; mimeType: string } | null;
  }> = [];
  try {
    for (const { fileIndex, ...item } of parsed.data) {
      if (fileIndex === undefined) {
        items.push({ ...item, upload: null });
        continue;
      }
      const file = files[fileIndex];
      if (!file) throw new Error("Missing file");
      if (item.kind === "photo") {
        const image = sharp(file.buffer, { limitInputPixels: 25_000_000 });
        const { format } = await image.metadata();
        if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error("Unsupported image");
        const bytes = await image.rotate().resize(1400, 1400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
        items.push({ ...item, upload: { bytes, mimeType: "image/webp" } });
      } else {
        const mimeType = audioType(file.buffer);
        if (!mimeType) throw new Error("Unsupported audio");
        items.push({ ...item, upload: { bytes: file.buffer, mimeType } });
      }
    }
  } catch {
    return res.status(400).json({ error: "Use a JPEG, PNG, or WebP photo, or a supported MP3, MP4, WebM, Ogg, or WAV audio file." });
  }

  const saved = await prisma.$transaction(async (db) => {
    const owner = await db.proposal.updateMany({ where, data: { updatedAt: new Date() } });
    if (!owner.count) return null;
    const proposalId = where.id;
    const existing = await db.letterMedia.findMany({ where: { proposalId }, select: { id: true, kind: true } });
    if (items.some((item) => item.id && !existing.some(({ id, kind }) => item.id === id && item.kind === kind))) return null;
    await db.letterMedia.deleteMany({ where: { proposalId, id: { notIn: items.flatMap(({ id }) => id ? [id] : []) } } });
    for (const [position, { id, kind, text, date, upload }] of items.entries()) {
      const fields = { position, text, date: kind === "photo" ? date ?? null : null };
      if (id) await db.letterMedia.update({ where: { id }, data: fields });
      else if (upload) await db.letterMedia.create({
        data: { proposalId, kind, ...fields, mimeType: upload.mimeType, bytes: new Uint8Array(upload.bytes) },
      });
    }
    return db.proposal.findUnique({ where, select: { media: orderedMedia } });
  });
  return saved ? res.json(saved) : res.status(409).json({ error: "The media list changed. Reopen the proposal and try again." });
});

export default router;
