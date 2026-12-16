import { Prisma } from "@prisma/client";
import { Response } from "express";

export const mediaMetadata = {
  id: true, kind: true, text: true, date: true,
} satisfies Prisma.LetterMediaSelect;

export const orderedMedia = { select: mediaMetadata, orderBy: { position: "asc" as const } };

export function sendLetterMedia(res: Response, media: { mimeType: string; bytes: Uint8Array }) {
  res.set("Cross-Origin-Resource-Policy", "same-origin");
  return res.type(media.mimeType).send(Buffer.from(media.bytes));
}
