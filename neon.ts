import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  auth: true,
  functions: {
    api: {
      name: "Speciallyo API",
      source: "build/neon-api",
      bundler: "none",
      env: {
        NODE_ENV: "production",
        CLIENT_URL: "https://speciallyo.web.app",
        JWT_SECRET: { value: process.env.JWT_SECRET, required: true },
        ALLOW_LEGACY_PASSWORD_UPGRADE: process.env.ALLOW_LEGACY_PASSWORD_UPGRADE ?? "true",
        RESET_EMAIL_API_KEY: { value: process.env.RESET_EMAIL_API_KEY, required: false },
        RESET_EMAIL_FROM: { value: process.env.RESET_EMAIL_FROM, required: false },
      },
    },
  },
});
