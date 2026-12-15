import "dotenv/config";

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must contain at least 32 characters.");
}

export const config = {
  jwtSecret,
  port: Number(process.env.PORT || 5000),
  clientOrigin: new URL(process.env.CLIENT_URL || "http://localhost:5173").origin,
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS || 0),
  allowLegacyPasswordUpgrade: process.env.ALLOW_LEGACY_PASSWORD_UPGRADE === "true",
  resetEmailApiKey: process.env.RESET_EMAIL_API_KEY,
  resetEmailFrom: process.env.RESET_EMAIL_FROM,
};
