# Speciallyo feature roadmap

## Product direction

Make it easy to turn a shared memory into a personal letter. A creator can still write and share a simple proposal in under two minutes. They can also add photos, a voice note, or a timed surprise when the occasion calls for it. The recipient opens the letter in a mobile browser and replies without creating an account.

Speciallyo already has an interactive envelope, a surprise note after acceptance, link and QR sharing, replies, and optional date planning. The first new feature combination is **a template gallery, a photo story, and a protected sharing link**. The gallery helps someone get started, the story makes the page personal, and the sharing controls give them a way to limit access.

## Phase 0 · Production readiness

Complete the production steps in [PLAN.md](PLAN.md). Rotate the exposed database credential, deploy the API-backed build, and verify that older links and replies survive the cutover. Test the existing creator and recipient flows on iPhone Safari and Android Chrome. This is the gate for releasing the features below with real user content.

**Status** Blocked on authorized Neon and Firebase project access and a hosted HTTPS API. Local feature development can proceed while this release gate is open.

## Phase 1 · Templates and themes

| Feature | What to build | Acceptance check |
| --- | --- | --- |
| Template gallery | Start with **Classic Letter**, **Our Story**, **Date Invitation**, and **Big Question**. Include editable sample copy, distinct envelope styles, and a playable example before sign-in. | A creator can choose a template, personalize it, and share it from a phone in under two minutes after signing in. |
| Theme and mobile preview | Give each template a coordinated palette, typography, and seal. Offer a small set of presets and an optional signature. Use the same renderer in preview and on the shared page. | A style change updates the preview immediately. Changing themes preserves the creator's text and media. |

Keep the default builder at **Write → Personalize → Share**. Style changes belong in Personalize. Existing proposals use the classic theme, and creators can opt into the new styles when editing. Launch **Our Story** as a written letter with memory prompts, then add the photo sequence in Phase 3.

**Status** Implemented locally. API and database checks confirmed that themes and signatures persist and existing letters retain the classic style. A mobile-sized Chromium test verified the template preview, sign-up handoff, theme change, and published letter. Physical-device testing and deployment are part of the release gate.

## Phase 2 · Private sharing

Add optional passcodes and expiry under Share. Show a neutral chat preview. The API must verify access before returning content. Expired and archived links must stop serving the letter and accepting replies.

**Status** Implemented locally. The API checks access for letter content, replies, date plans, and visits. Changing the passcode invalidates earlier unlocks. The builder uses the creator’s local time for expiry. The migration leaves existing letters open with no expiry by default. API and Chromium tests passed. The Firebase headers and chat preview remain to be verified after deployment.

Passcodes protect media links served through the letter. Private uploads and protected media delivery belong to Phase 3.

## Phase 3 · Photo stories and voice notes

| Feature | What to build | Acceptance check |
| --- | --- | --- |
| Photo story | Add up to five optional moments with a photo, caption, and optional date. Allow reordering and let the recipient skip to the question. Starter prompts can suggest a first meeting, a favorite memory, and a hope for the future. | The creator can add, replace, and reorder moments from a phone. The recipient can read captions, navigate each moment by keyboard, and open the question while images finish loading. |
| Voice note | Let creators record or upload one short message, preview it, replace it, and supply a text version. Let the recipient tap to play. | Playback works on both mobile browsers being tested. The written message is available when audio is muted, fails, or cannot be used. |
| Media management | Reuse the existing photo ordering model where practical. Add upload limits, image resizing, private storage, short-lived media access for protected letters, and a way for creators to delete uploads. Strip location metadata from uploaded photos. | A restricted photo or voice note follows the same access rules as the letter. Removing a media item removes it from the recipient view and initiates storage cleanup. |

**Status** Implemented locally. The site uses its original pink LoveLink design and keeps the template, theme, and sharing options. Story media is stored in PostgreSQL and served through the same access checks as the letter. The API verified media permissions, photo metadata removal, and deletion. A mobile-sized Chromium test verified photo upload and voice recording with a simulated microphone. Physical-device checks and deployment remain pending.

## Phase 4 · Scheduled reveal

Let a creator choose when a published letter opens. Use a clear timezone in the editor, show the unlock time to the recipient, and keep the content server-side until then. Give the creator a preview that only they can access. Apply the same rules to media requests and replies.

**Status** Implemented locally. Creators set an opening time in their device’s time zone and can preview the letter from the dashboard. The recipient sees the opening time in their own time zone. The waiting page checks the server again at opening time, then prompts for a passcode when one is set. API and Chromium tests passed. The migration gives existing links no opening delay by default. Production deployment remains pending.

## Phase 5 · Follow-up and keepsakes

- **Reply email.** Let creators opt in to a notification that links to the dashboard. Send one email per saved reply even if the recipient retries, and keep private content out of email by default.
- **Calendar handoff.** After a date plan is saved, offer an **Add to calendar** download to both sides. Show the agreed time and timezone before export, and keep the calendar entry neutral unless the person saving it chooses otherwise.
- **Printable keepsake.** Let the creator print the letter and selected story moments in a clean layout. Make the surprise note an explicit inclusion choice. Keep the recipient's response and date details out of the export by default.

**Status** Implemented locally. The reply-email queue and duplicate handling were verified with a simulated sender. Resend setup and live delivery verification are part of deployment. Both sides can download a one-hour calendar event after a date plan with a recorded time zone is saved. Earlier plans with no recorded time zone remain visible in the dashboard. Chromium verified the calendar download and the owner-only keepsake’s print layout and inclusion choices.

## Release checks and measures

- Test chat previews, passcodes, expiry, archive, and scheduled opening on the published link. Verify that previews and direct media requests respect the same privacy settings.
- Verify the supported mobile browsers, keyboard navigation, and reduced motion. Keep **Not now** visible wherever a reply can be sent, and make failure and retry states clear.
- Measure time from template selection to publication, template-to-publish completion, recipient reply save failures, and adoption of stories and voice notes. Record product events without collecting letter text, passcodes, photos, or audio.
- Keep basic proposals usable without any uploads, third-party media, notifications, or optional effects.
