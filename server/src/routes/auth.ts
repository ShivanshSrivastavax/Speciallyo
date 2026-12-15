import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { config } from "../config";
import { prisma } from "../db";
import { authenticateToken, AuthRequest } from "../middleware/auth";

const router = Router();
const email = z.string().trim().toLowerCase().max(254).email();
const password = z.string().min(8, "Use at least 8 characters.").refine(
  (value) => !bcrypt.truncates(value), "Password must be at most 72 bytes."
);
const registration = z.object({ name: z.string().trim().min(2).max(80), email, password });
const login = z.object({ email, password: z.string().min(1).max(1024) });
const resetRequest = z.object({ email });
const resetPassword = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function session(account: { id: string; name: string; email: string; sessionVersion: number }) {
  const { id, name, email } = account;
  return {
    user: { id, name, email },
    token: jwt.sign({ version: account.sessionVersion }, config.jwtSecret, {
      algorithm: "HS256", subject: id, expiresIn: "7d", issuer: "speciallyo",
    }),
  };
}

router.post("/register", async (req, res) => {
  const input = registration.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const { name, email, password } = input.data;
  try {
    const account = await prisma.user.create({
      data: { name, email, passwordHash: await bcrypt.hash(password, 12) },
    });
    return res.status(201).json(session(account));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    throw error;
  }
});

const dummyHash = bcrypt.hashSync("Invalid credentials", 12);

router.post("/login", async (req, res) => {
  const input = login.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const { email, password } = input.data;
  const account = await prisma.user.findUnique({ where: { email } });
  const storedHash = account?.passwordHash || "";
  const isBcrypt = /^\$2[aby]\$/.test(storedHash);
  const matches = await bcrypt.compare(password, isBcrypt ? storedHash : dummyHash);
  if (account && isBcrypt && matches) return res.json(session(account));

  if (account && config.allowLegacyPasswordUpgrade && /^[a-f0-9]{64}$/.test(storedHash)
      && !bcrypt.truncates(password)) {
    const candidate = hashToken(password + "_speciallyo_salt");
    if (timingSafeEqual(Buffer.from(candidate), Buffer.from(storedHash))) {
      const upgraded = await prisma.user.updateMany({
        where: { id: account.id, passwordHash: storedHash, sessionVersion: account.sessionVersion },
        data: { passwordHash: await bcrypt.hash(password, 12) },
      });
      if (upgraded.count) return res.json(session(account));
    }
  }
  return res.status(401).json({ error: "Invalid email or password. You can request a password reset." });
});

router.post("/request-reset", async (req, res) => {
  const input = resetRequest.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Enter a valid email address." });
  if (!config.resetEmailApiKey || !config.resetEmailFrom) {
    return res.status(503).json({ error: "Password reset email is temporarily unavailable." });
  }

  const token = randomBytes(32).toString("hex");
  const updated = await prisma.user.updateMany({
    where: { email: input.data.email },
    data: { passwordResetTokenHash: hashToken(token), passwordResetExpiresAt: new Date(Date.now() + 30 * 60_000) },
  });
  res.status(202).json({ message: "If an account exists, a reset link will be sent to that email address." });
  if (updated.count) {
    const link = new URL("/reset-password", config.clientOrigin);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      const sent = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${config.resetEmailApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: config.resetEmailFrom,
          to: [input.data.email],
          subject: "Reset your Speciallyo password",
          text: `Open this link within 30 minutes to reset your password: ${link}`,
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!sent.ok) console.error("Password reset email delivery failed", sent.status);
    } catch {
      console.error("Password reset email delivery failed");
    }
  }
});

router.post("/reset-password", async (req, res) => {
  const input = resetPassword.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: input.error.issues[0].message });
  const updated = await prisma.user.updateMany({
    where: {
      passwordResetTokenHash: hashToken(input.data.token),
      passwordResetExpiresAt: { gt: new Date() },
    },
    data: {
      passwordHash: await bcrypt.hash(input.data.password, 12),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      sessionVersion: { increment: 1 },
    },
  });
  if (!updated.count) return res.status(400).json({ error: "This reset link is invalid or expired." });
  return res.json({ message: "Password updated. Sign in with your new password." });
});

router.get("/me", authenticateToken, (req: AuthRequest, res) => res.json({ user: req.user }));

export default router;
