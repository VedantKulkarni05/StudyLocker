# Project status

Checkpoint **5 December 2026**. The app and Figma showcase are on GitHub. Public deployment and scheduler activation are pending.

## Completed

- Responsive landing page and private workspace, mobile navigation, and light, system, and three dark theme presets.
- Clerk email/password integration, signup verification, recovery/account interfaces, and session-protected API access.
- Persisted private lockers, saved links, uploads, labels, name search, filters, image previews, and PDF annotation with annotated copy downloads.
- Expiry, Trash, restoration, cleanup claims, and retryable cleanup implementation.
- Both Supabase migrations applied to the development project, including all five security audit fixes.
- A clean install, **41 tests**, type checks, and builds passed. The npm audit reported zero known advisories. A local browser pass checked the landing page, locker navigation during uploads, and PDF rendering with fixture data.
- Hosted read-only checks confirmed the new schema/functions and denied unauthenticated access.

## Resume here

1. Start the existing installation with `npm run dev`. Preserve the current local environment files and provider applications; do not rerun the migrations.
2. Repeat the browser flow after the security migration: sign in, create a locker, save a link, upload files, preview/download, extend expiry, Trash, and restore.
3. Complete the live checks in [RELEASE.md](RELEASE.md), especially two-account API/Storage isolation, remaining file formats, failed uploads, and hosted concurrency.
4. When ready to deploy, follow the two-project Vercel instructions in [SETUP.md](SETUP.md#vercel-deployment).
5. Once the API is reachable, register and verify Supabase Cron. Until then, local startup does not perform unattended permanent cleanup.
6. Update the README with verified deployed links. Add the optional demo video when ready.

The fixture browser checks supplement the earlier provider checks. The full browser flow using live Clerk and Supabase remains on the release checklist.

## Agreed scope

Version one is a private exam-material workspace. Sharing, AI/OCR, note editing, custom labels, nested folders, email reminders, revision tracking, payments, and native apps remain deferred. Account/record limits and token-safe deletion behaviour are documented in the [security notes](SECURITY.md).
