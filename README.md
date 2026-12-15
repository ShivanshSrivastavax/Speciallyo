# Speciallyo

Write a personal proposal letter, publish a shareable link or QR code, and see the recipient's reply. The React frontend is configured for Firebase Hosting. The Express API owns authentication and uses Prisma to access PostgreSQL.

## Run locally

Use Node 22.12 or newer and PostgreSQL. The included Compose file starts a local PostgreSQL database with `docker compose up -d`. A locally installed PostgreSQL server also works.

1. Copy [server/.env.example](server/.env.example) to `server/.env`. Use a development database and generate a signing secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. From the repository root, run the commands below. Apply migrations only to the development database configured in the first step.

   ```sh
   cd server
   npm ci
   npm run prisma:generate
   npx prisma migrate deploy
   npm run dev
   ```

3. In a second terminal, start the frontend.

   ```sh
   cd client
   npm ci
   npm run dev
   ```

The defaults are `http://localhost:5000` for Express and `http://localhost:5173` for Vite. If you use another hostname or port, set `CLIENT_URL` to the browser origin and `VITE_API_URL` to the API base URL. The fictional example at `/demo` works without seed data or an account. To test the full workflow, register an account in your local database.

## Verification

```sh
npm run lint --prefix client
npm run build
npm run build --prefix server
```

For the API smoke test, apply the migrations to a disposable local PostgreSQL database. Set `TEST_DATABASE_URL` to that database connection string in your shell and run `npm test`. The test starts its own API process and exercises registration, ownership, draft and archive visibility, retry deduplication, and date plans with fictional records.

## Release checklist

1. Revoke the exposed Neon credential and review available activity logs. Use a maintenance page if needed during the cutover. Use distinct PostgreSQL credentials for runtime and migrations. The runtime role needs only access to the application tables and sequences it uses.
2. Verify the existing schema and take a backup. For an existing database whose pre-change tables match the baseline and have no Prisma migration history, mark `20261215000000_baseline` applied with `npx prisma migrate resolve --applied 20261215000000_baseline`, then run `npx prisma migrate deploy`. Apply both migrations normally on a fresh database. Test the procedure on a staging copy first. [Prisma baselining guide](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)
3. Deploy Express to an HTTPS Node host. Configure `DATABASE_URL`, a fresh `JWT_SECRET`, `CLIENT_URL`, and `TRUST_PROXY_HOPS` if the host puts the API behind trusted proxies. Run `npm ci`, `npm run prisma:generate`, and `npm run build` before starting with `npm run start`. Confirm `/health` and test API operations against the intended database.
4. Configure `RESET_EMAIL_API_KEY` and `RESET_EMAIL_FROM` with a verified Resend sender, then verify delivery to a staging test account before inviting existing users to reset their passwords. Legacy SHA‑256 sign-in is disabled by default. Enable `ALLOW_LEGACY_PASSWORD_UPGRADE` only when the incident review supports it. Authenticated bcrypt accounts can sign in with their existing password. All prior browser sessions require a new sign-in. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)
5. Set `VITE_API_URL` to the HTTPS API origin before building `client/dist` for Firebase. Alternatively, route `/api` to your API on the same origin before the SPA fallback. Keep database configuration and mail credentials server-side.
6. Confirm that both recipient paths, `/p/:slug` and `/propose/:slug`, resolve to the same letter. Test sharing, QR scanning, saving replies, and dashboard refresh on iPhone Safari, Android Chrome, and with keyboard navigation before release.

See [PLAN.md](PLAN.md) for the release goals and test matrix.
