import "dotenv/config";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !/^postgres(?:ql)?:\/\//.test(databaseUrl)) {
  throw new Error("DATABASE_URL must be a PostgreSQL connection string.");
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters.");
}

const port = Number(process.env.PORT || 5000);
if (!Number.isSafeInteger(port) || port < 0 || port > 65535 || (process.env.NODE_ENV === "production" && port === 0)) {
  throw new Error("PORT must be a valid listening port.");
}

let clientUrl: URL;
try {
  clientUrl = new URL(process.env.CLIENT_URL || "http://localhost:5173");
} catch {
  throw new Error("CLIENT_URL must be the frontend origin. Use HTTPS in production.");
}
if (!["http:", "https:"].includes(clientUrl.protocol) || clientUrl.username || clientUrl.password
    || clientUrl.pathname !== "/" || clientUrl.search || clientUrl.hash
    || (process.env.NODE_ENV === "production" && clientUrl.protocol !== "https:")) {
  throw new Error("CLIENT_URL must be the frontend origin. Use HTTPS in production.");
}

const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0) {
  throw new Error("TRUST_PROXY_HOPS must be a non-negative integer.");
}

for (const purpose of ["RESET", "REPLY"]) {
  if (Boolean(process.env[`${purpose}_EMAIL_API_KEY`]) !== Boolean(process.env[`${purpose}_EMAIL_FROM`])) {
    throw new Error(`Set both ${purpose}_EMAIL_API_KEY and ${purpose}_EMAIL_FROM to enable email delivery.`);
  }
}

export const config = {
  jwtSecret,
  port,
  clientOrigin: clientUrl.origin,
  trustProxyHops,
  allowLegacyPasswordUpgrade: process.env.ALLOW_LEGACY_PASSWORD_UPGRADE === "true",
  resetEmailApiKey: process.env.RESET_EMAIL_API_KEY,
  resetEmailFrom: process.env.RESET_EMAIL_FROM,
  replyEmailApiKey: process.env.REPLY_EMAIL_API_KEY,
  replyEmailFrom: process.env.REPLY_EMAIL_FROM,
};
