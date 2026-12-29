import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config";
import authRoutes from "./routes/auth";
import proposalRoutes from "./routes/proposals";
import publicRoutes from "./routes/public";
import { prisma } from "./db";

const app = express();
app.set("trust proxy", config.trustProxyHops);
app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: "64kb" }));
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // limit each IP to 300 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", limiter);

// Routes
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method === "GET",
  message: { error: "Too many attempts. Please try again shortly." },
}), authRoutes);
app.use("/api/proposals", proposalRoutes);
app.use("/api/public/proposals", publicRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/ready", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await prisma.$queryRaw`
      SELECT p."opensAt", p."passcodeHash", p."notifyOnReply", u."sessionVersion",
        r."planStartsAt", m."id", n."finishedAt"
      FROM "Proposal" p, "User" u, "ProposalResponse" r, "LetterMedia" m, "ReplyNotification" n
      LIMIT 0
    `;
    return res.json({ status: "ready" });
  } catch {
    return res.status(503).json({ status: "unavailable" });
  }
});

// Global Error Handler
app.use((error: { status?: number; type?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: "Invalid JSON request." });
    return;
  }
  if (error.status === 413) {
    res.status(413).json({ error: "Request is too large." });
    return;
  }
  console.error("Unexpected API error", error instanceof Error ? error.name : "");
  res.status(500).json({ error: "Internal server error" });
});

export default app;
