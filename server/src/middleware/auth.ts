import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { prisma } from "../db";

export interface AuthRequest extends Request {
  user?: { id: string; name: string; email: string };
}

export async function authenticateToken(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Please sign in." });

  let claims;
  try {
    claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], issuer: "speciallyo" });
  } catch {
    return res.status(401).json({ error: "Your session expired. Please sign in again." });
  }
  if (typeof claims === "string" || !claims.sub || !Number.isInteger(claims.version)) {
    return res.status(401).json({ error: "Please sign in again." });
  }

  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, name: true, email: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== claims.version) {
    return res.status(401).json({ error: "Please sign in again." });
  }
  req.user = { id: user.id, name: user.name, email: user.email };
  next();
}
