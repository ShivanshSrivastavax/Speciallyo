# Speciallyo improvement plan

See the [feature roadmap](FEATURE_ROADMAP.md) for the planned releases after the production foundation.

## Release goal

A first-time creator can write, preview, publish, and share a proposal from a phone in under two minutes after signing in. A recipient can open the link without an account, send a reply, and see confirmation after Speciallyo saves it. The creator can see the reply and any date plan in the dashboard.

Keep the existing proposal links, QR codes, and response history working. Use the current Firebase frontend and Express, Prisma, and PostgreSQL stack for this release.

## 1. Contain the credential exposure

1. Confirm which Neon credential appears in the deployed frontend and which services depend on it. Revoke or rotate the exposed credential. If the current site depends on it, use a temporary maintenance page until the API-backed build is ready.
2. Review available Neon access and change logs for unexpected activity. Inventory the affected database roles and decide whether existing accounts require a reset. Keep credentials out of logs, tickets, and frontend configuration.
3. Provision a dedicated database role for the Express runtime with the permissions it needs. Keep migration credentials separate and configure both as server-side secrets.

**Done when** the exposed credential is revoked, the public frontend has no working direct database access, and the replacement database credentials stay server-side.

## 2. Move authentication and data access to Express

1. Reuse the Express auth, proposal, and public routes. Point the React auth store, builder, dashboard, and recipient page at the API. Remove the browser Neon client and hard-coded connection string. Derive ownership from the verified server session for every creator read and write.
2. Require a signing secret at startup, restrict CORS to the intended frontend origins, and apply rate limits to authentication and public reply routes. Validate proposal fields and content URLs on the server.
3. Verify existing bcrypt passwords on the server. For accounts with legacy SHA-256 hashes, use a verified reset where exposure is suspected. If those accounts can safely migrate on sign-in, verify the legacy password on the server once and upgrade the stored hash after successful verification. Replace existing browser-generated sessions and require users to sign in again after cutover.
4. Add a versioned migration for lifecycle state and preserve present data. Map existing published proposals to **Published** and existing unpublished proposals to **Draft**. Keep IDs, slugs, and response history. New proposals start as drafts. Draft and archived links are unavailable to recipients, and creators can publish or archive from the dashboard.
5. Choose a deployment target for Express and configure the Firebase frontend to use its HTTPS API URL. Update the local setup guide to use PostgreSQL and document the frontend API URL, server environment variables, migrations, and seed data.

**Done when** existing published links resolve on both supported URL paths, users can access only their own proposals and responses, draft and archived links cannot receive replies, and the built frontend contains no database credentials.

## 3. Make recipient replies reliable

1. Save **Yes** or **Not now** on the server as a structured reply. Celebrate after a successful save. While submitting, show progress and prevent duplicate taps. On failure, keep the recipient's input and show a retry action. Use a submission key so retrying the same request returns the saved reply.
2. Return the surprise note after a saved acceptance. Keep it out of the initial proposal response, page metadata, and link previews. Explain to creators that anyone with an active link can open the proposal and respond.
3. Save acceptance before offering optional date planning or a choice between two activities. Attach the plan to the saved reply so skipping the follow-up still leaves an acceptance. Store date, time, activity, and location as distinct fields where applicable and retain existing replies for display.
4. Lead the dashboard with the latest reply, its timestamp, and any chosen plan. Keep visit counts secondary. If a creator already has the dashboard open, provide a clear way to refresh the replies.

**Done when** the recipient can retry after an interrupted save, a repeated request creates one reply, and the creator sees a saved acceptance even if the recipient closes the follow-up screen.

## 4. Redesign the creator and recipient flows

- **Landing page.** Show one finished example and a clear **Create a proposal** action. Let visitors try a fictional demo without creating an account.
- **Builder.** Rework create and edit into three steps, **Write → Personalize → Share**. Start with a suggested question and a simple template. Put GIFs, Spotify, animation, and date planning under optional settings. Preserve work between steps and validate inputs before publishing.
- **Preview and sharing.** Reuse the recipient presentation for the builder preview. Preview the envelope, question, reply, and follow-up without writing responses or visits. Make **Copy link** the primary action after publish and keep **Download QR code** beside it.
- **Recipient page.** Use a warm ivory background, deep rose accents, and a serif heading. Show who sent the letter when the creator provides a sender name. Let the recipient open the envelope, read the message, and see the question on its own screen. Use one optional visual and make music user-initiated.
- **Load time.** Load the editor and dashboard code on their own routes. Defer optional media so the recipient can open the letter while media finishes loading.
- **Accessibility.** Keep **Not now** visible and actionable even when evasion is selected. Make each offered animation behave consistently in preview and on the shared page. Support keyboard focus, readable contrast, screen-reader announcements for saves and errors, and reduced motion.

**Done when** a first-time creator can publish and share from a phone in under two minutes after signing in, and the shared page matches what they previewed.

## 5. Verify and release

| Check | Pass condition |
| --- | --- |
| Creator workflow | A seeded staging account can create, edit, preview, publish, copy the link, download a scannable QR code, and archive a proposal. |
| Recipient workflow | iPhone Safari and Android Chrome can open a shared link, record both reply types, and complete or skip follow-up. Keyboard-only use and reduced-motion settings work throughout. |
| Save and retry | A failed save leaves the form intact and shows a retry action. Retrying creates one response, and the dashboard shows the correct reply and plan. |
| Access and migration | Two distinct test accounts can access only their own creator records. Older links, responses, and unpublished proposals retain their expected behavior. Public responses omit the surprise note until acceptance. |
| Production readiness | Frontend build, lint, backend type checking, migration checks, and staging smoke tests pass. Generated frontend assets contain no database credentials. |

Deploy the API and database changes to staging first with fictional data. Use additive schema changes and verify backups before production migration. For a production issue, roll back to a previously verified API-backed release or restore the maintenance page. After launch, monitor authentication errors, failed reply saves, and broken proposal links.
