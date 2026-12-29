# Speciallyo

Write a personal proposal letter, publish a shareable link or QR code, and see the recipient's reply. The React frontend is configured for Firebase Hosting. The Express API owns authentication and uses Prisma to access PostgreSQL.

## Run locally

Use the Node 22 LTS release from [.nvmrc](.nvmrc), with version 22.12 or later, and PostgreSQL. The included Compose file starts a local PostgreSQL database with `docker compose up -d`. A locally installed PostgreSQL server also works.

1. Copy [server/.env.example](server/.env.example) to `server/.env`. Use a development database and generate a signing secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. From the repository root, run the commands below. Apply migrations only to the development database configured in the first step.

   ```sh
   cd server
   npm ci
   npm run prisma:generate
   npm run prisma:migrate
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

The [Verify workflow](.github/workflows/verify.yml) runs on pushes and pull requests. It builds the client and API, applies migrations to a fresh PostgreSQL database, runs the smoke test, and checks container readiness.

```sh
npm run lint --prefix client
npm run build
npm run build --prefix server
```

For the API smoke test, apply the migrations to a disposable local PostgreSQL database. Set `TEST_DATABASE_URL` to that database connection string in your shell and run `npm test`. The test starts its own API process and exercises registration, ownership, draft and archive visibility, retry deduplication, and date plans with fictional records.

## Release checklist

1. Revoke the exposed Neon credential and review available activity logs. Older commits contain the exposed credential, so keep the replacement in your secret manager. Use a maintenance page if needed during the cutover. Set separate PostgreSQL credentials for application runtime and migrations.
2. Verify the existing schema and take a backup. For an existing database with no Prisma migration history, compare the schema against the baseline and mark `20261215000000_baseline` applied only if it matches. Run `npx prisma migrate resolve --applied 20261215000000_baseline` from `server` in that case, then run `npm run prisma:migrate`. A fresh database uses `npm run prisma:migrate` directly. Test the procedure in staging before running it against production. [Prisma baselining guide](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)
3. Deploy Express to an HTTPS Node host. Use the `server` directory as the service root, and configure `DATABASE_URL`, a fresh `JWT_SECRET`, `CLIENT_URL` as the exact HTTPS frontend origin, and `TRUST_PROXY_HOPS` as the host’s trusted proxy hop count. Use `NODE_ENV=production` and the port supplied by the host. Set reverse proxy upload limits to at least 20 MB for story media. Configure the host’s readiness check to use `/ready`.
4. Configure `RESET_EMAIL_API_KEY` and `RESET_EMAIL_FROM` with a verified Resend sender, then verify delivery to a staging test account before inviting existing users to reset their passwords. Legacy SHA‑256 sign-in is disabled by default. Enable `ALLOW_LEGACY_PASSWORD_UPGRADE` only when the incident review supports it. Authenticated bcrypt accounts can sign in with their existing password. All prior browser sessions require a new sign-in. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)
5. Set `VITE_API_URL` to the HTTPS API origin and run `npm run build:release --prefix client`. Firebase Hosting runs the same release check before publishing. Keep database configuration and mail credentials server-side. [Firebase deployment hooks](https://firebase.google.com/docs/cli#predeploy_and_postdeploy_hooks)
6. Confirm that both recipient paths, `/p/:slug` and `/propose/:slug`, resolve to the same letter. Test sharing, QR scanning, saving replies, and dashboard refresh on iPhone Safari, Android Chrome, and with keyboard navigation before release.
7. To enable opt-in reply emails, configure `REPLY_EMAIL_API_KEY` and `REPLY_EMAIL_FROM` with your Resend sender on an API host that allows background processing between requests. Verify delivery to a staging mailbox. The API queues one notice per saved reply and retries within Resend’s idempotency window. [Resend idempotency documentation](https://resend.com/docs/dashboard/emails/idempotency-keys)

### API build and start

For a native Node host, use these commands from `server`.

```sh
npm ci
npm run prisma:generate
npm run build
npm run start
```

For a container host, build from the repository root with `docker build -t speciallyo-api server`. Provide the runtime settings through the host secret manager. Run the migration step separately with the migration role before pointing traffic at the new API. The image includes the Prisma schema and migration command for that job. Check `/ready` for database and schema readiness and `/health` for process liveness.

The production API runs on Neon Functions. From the repository root, build the Linux ARM64 bundle and deploy it to the linked branch. Keep the function's JWT secret and any reset email settings in the ignored `server/.env`.

```powershell
npm ci --prefix server
npm run prepare:neon --prefix server
neon deploy --project-id royal-poetry-03626180 --branch production --env server/.env --no-env-pull
```

The Neon deployment enables upgrade-on-sign-in for existing legacy accounts by default. Set `ALLOW_LEGACY_PASSWORD_UPGRADE=false` in `server/.env` when the migration window closes. Password reset emails require a verified sender. Reply email delivery requires a background worker.

For a Firebase release, run Hosting deploy from the repository root. The build reads the public API origin from `client/.env.production`.

```powershell
npm ci --prefix client
firebase deploy --only hosting --project speciallyo
```

See [PLAN.md](PLAN.md) for the release goals and test matrix.
