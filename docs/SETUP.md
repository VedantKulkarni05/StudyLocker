# Setup and deployment

The repository contains an existing Clerk integration. A fresh installation needs provider configuration and ordered database migrations; it does not need a second authentication implementation.

## Current development installation

Clerk email/password signup/login and email verification are configured. Supabase trusts that Clerk instance, and both migrations were applied successfully on **5 December 2026**. Existing provider keys are in ignored local configuration files.

For this installation, preserve the existing keys and database. Start with `npm run dev`. Vercel deployment and the hosted cleanup schedule remain pending.

## Local environment

Use Node.js 22.12 or newer. From the repository root:

```bash
npm ci
cp -n apps/web/.env.example apps/web/.env.local
cp -n apps/api/.env.example apps/api/.env.local
```

`cp -n` leaves existing files intact. Keep private values in these ignored files. Never add privileged keys to a `VITE_` variable: Vite exposes those values in the browser build.

### Web application

File: `apps/web/.env.local`.

| Variable                     | Required       | Value                                                                       |
| ---------------------------- | -------------- | --------------------------------------------------------------------------- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes            | Clerk publishable key for the same instance used by the API.                |
| `VITE_API_URL`               | For deployment | API base origin, without an `/api` suffix. Leave empty for the local proxy. |
| `VITE_DEMO_VIDEO_URL`        | No             | Hosted media URL for the landing-page video section.                        |

### API

File: `apps/api/.env.local`.

| Variable                    | Required              | Value                                                                                                              |
| --------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `CLERK_PUBLISHABLE_KEY`     | Yes                   | Clerk publishable key.                                                                                             |
| `CLERK_SECRET_KEY`          | Yes                   | Server-only Clerk secret key for the same instance.                                                                |
| `SUPABASE_URL`              | Yes                   | Supabase project API URL.                                                                                          |
| `SUPABASE_PUBLISHABLE_KEY`  | Yes                   | Supabase publishable key, or compatible legacy anon key.                                                           |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes                   | Server-only Supabase secret key, or legacy service-role key. The variable name also accepts the modern secret key. |
| `FRONTEND_ORIGINS`          | Yes outside localhost | Comma-separated exact frontend origins. Defaults to `http://localhost:5173`.                                       |
| `CLEANUP_SECRET`            | For cleanup           | Random secret of at least 32 characters, shared only with the scheduler.                                           |
| `PORT`                      | No                    | Local API port; defaults to `3001`.                                                                                |

The API dev command loads `.env` followed by `.env.local`; the latter overrides duplicate file entries. Existing process environment values take precedence. Vite also loads local environment files from `apps/web`. Restart the relevant process after changing configuration. If you change the API port, update the local proxy in `apps/web/vite.config.ts` as well.

## Clerk

For the existing project, reuse its configured application and instance. For a fresh installation:

1. Create a Clerk development application. Use email/password signup and sign-in, signup email verification, and Clerk's prebuilt recovery/account controls.
2. Put the publishable key in both application environment files and the secret key only in the API file.
3. Configure the Supabase integration so session tokens include `"role": "authenticated"`.
4. Keep the Clerk instance consistent across the frontend, API, and Supabase third-party provider.

The application uses `/sign-in`, `/sign-up`, and `/app`. Its prebuilt Clerk components handle verification and recovery routes. Google and passwordless email-code sign-in are outside the current configuration.

See [Clerk's Supabase integration guide](https://clerk.com/docs/guides/development/integrations/databases/supabase). This integration uses third-party authentication, rather than the deprecated Supabase JWT-template approach.

The planned first hosted preview uses Clerk development keys on Vercel provider URLs. Moving Clerk to production requires an owned domain and production configuration; it is a separate step from deploying this preview. See [Clerk on Vercel](https://clerk.com/docs/guides/development/deployment/vercel).

## Supabase

For a fresh installation:

1. Create a dedicated Supabase project and save its database password privately. The application uses the Data API; it does not need that password in its environment files.
2. In Authentication → Third-party Auth, add Clerk using the **full HTTPS issuer URL** of the matching Clerk instance, for example `https://your-instance.clerk.accounts.dev`.
3. Add the project API URL, publishable key, and server-only secret key to the API environment file.
4. Apply the migrations below.
5. Confirm that the `study-materials` bucket is private, its file limit is 20 MiB, and its allowed MIME types match the supported formats.

The free provider storage allowance is shared across the entire project. The application's 100 MiB per-account allowance does not provision a separate provider quota for each user. See [Supabase storage quotas](https://supabase.com/docs/guides/platform/manage-your-usage/storage-size).

## Database migrations

Run migrations through the Supabase SQL Editor, once per file, in this order:

| File                                                                                                | Purpose                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [`202612050001_studylocker.sql`](../supabase/migrations/202612050001_studylocker.sql)               | Tables, private bucket, ownership policies, lifecycle functions, and initial cleanup functions.                                       |
| [`202612050002_security_hardening.sql`](../supabase/migrations/202612050002_security_hardening.sql) | Conservative quotas, API-only signing, one-time upload grants, token-safe deletion, resource limits, throttling, and cleanup batches. |

The initial migration targets a dedicated project and intentionally fails if its resources already exist. Do not rerun it against the current installation. If only the initial migration is present in another installation, apply the second file as an upgrade.

The security upgrade is transactional and preserves existing lockers/materials. Existing files receive a three-hour deletion hold so legacy upload tokens can expire. It cannot revoke download URLs already issued by the old policy; those expire or stop working when their object is deleted.

Use the security migration with the matching API source. The updated API deliberately fails closed when its required database functions are missing.

## Run and verify locally

```bash
npm run dev
```

Open [the web application](http://localhost:5173). The API runs on port 3001, and the Vite proxy forwards local `/api` requests there.

`GET /api/health` reports `ok` and whether the expected provider variables are present. `configured: true` alone does not prove that credentials, migrations, policies, or the scheduler work.

Run the credential-free automated checks separately:

```bash
npm run check
```

Verify a fresh signup/login, a persisted locker and link, supported uploads, previews, and downloads against the real providers. Repeat the ownership checks with two separate accounts. Use the full [release checklist](RELEASE.md).

## Vercel deployment

**Not performed yet.** Deploy the frontend and API as two Vercel projects from the same repository.

| Setting                | Frontend                                        | API                                             |
| ---------------------- | ----------------------------------------------- | ----------------------------------------------- |
| Suggested project name | `studylocker-web`                               | `studylocker-api`                               |
| Root Directory         | `apps/web`                                      | `apps/api`                                      |
| Framework              | Vite                                            | Express                                         |
| Build command          | `cd ../.. && npm run build -w @studylocker/web` | `cd ../.. && npm run build -w @studylocker/api` |
| Output directory       | `dist`                                          | Framework default                               |
| Node version           | Compatible 22.x LTS or newer                    | Same                                            |

Include source files outside each Root Directory so `packages/shared` and the root workspace lockfile are available. The checked-in `vercel.json` files provide framework/build settings. Use the repository lockfile; if an install override is needed, run `npm ci` from the repository root.

1. Create both projects and identify their stable provider URLs.
2. Configure the API's server variables. Set `FRONTEND_ORIGINS` to the exact frontend origin and generate a random `CLEANUP_SECRET` of at least 32 characters.
3. Configure the frontend's publishable key and `VITE_API_URL` using the API base origin, without an `/api` suffix.
4. Deploy both projects. Redeploy when changing build-time `VITE_` values or server environment values.
5. Verify API health, authentication, uploads/downloads, and direct navigation to a deep frontend route such as `/app/trash`.
6. Register and verify the cleanup schedule below.

For preview deployments, add each permitted frontend origin explicitly; the API does not accept wildcard origins. Request bodies contain metadata rather than uploaded file bytes; files go directly to private Storage. Express runs as a Vercel Function and does not provide a durable in-process scheduler. See [Express on Vercel](https://vercel.com/docs/frameworks/backend/express).

## Scheduled cleanup

**Not activated yet.** Local `npm run dev` does not start a background cleanup loop.

After the API is reachable over HTTPS:

1. Enable Cron (`pg_cron`) and `pg_net` in Supabase.
2. In Vault, create `studylocker_api_url` containing the API base URL and `studylocker_cleanup_secret` containing the same random value as the API's `CLEANUP_SECRET`.
3. Run [`supabase/schedule.sql`](../supabase/schedule.sql) in the SQL Editor. It registers the cleanup request every five minutes.
4. Inspect both Cron job runs and the corresponding `pg_net` HTTP responses. Queueing an HTTP request successfully does not prove that the API processed it.
5. Check aggregate API cleanup logs and run the disposable-fixture release checks.

| HTTP status | Meaning                                                                              |
| ----------- | ------------------------------------------------------------------------------------ |
| `200`       | This run completed without reported pending locker work or failures.                 |
| `202`       | The bounded run has unfinished work; subsequent scheduled runs continue.             |
| `401`       | The cleanup secret is absent or incorrect.                                           |
| `503`       | Storage/database work failed or cleanup is not configured; retain records and retry. |

Expiry access restrictions take effect independently of this schedule. Physical deletion may occur later than its eligibility deadline if the provider is delayed or unavailable. See [Supabase Cron](https://supabase.com/docs/guides/cron).

## Demo video

Set `VITE_DEMO_VIDEO_URL` to a usable hosted media URL and rebuild/redeploy the frontend when the video is ready. Without it, the landing page omits the video section.

## Troubleshooting

| Symptom                                       | Check                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Authentication setup screen                   | The frontend publishable key and a restarted Vite process.                                  |
| API `NOT_CONFIGURED`                          | Required variables in the API's own environment file.                                       |
| API `SERVICE_UNAVAILABLE` after upgrading     | Both migrations, the correct Supabase URL/keys, and provider availability.                  |
| `401` on private requests                     | Clerk session/token, matching instances, and the configured authorized frontend origin.     |
| `403 ORIGIN_DENIED`                           | An exact matching origin in `FRONTEND_ORIGINS`.                                             |
| Storage allowance full despite a small upload | Each pending upload needs a 20 MiB reservation; Trash and queued deletion still count.      |
| `429 RATE_LIMITED`                            | Wait for the next minute; see [security limits](SECURITY.md#resource-and-request-limits).   |
| Deleted bytes remain in usage                 | The upload-token hold and a successful scheduled cleanup run.                               |
| Locker expired but files remain stored        | Expiry restrictions work independently; confirm that the hosted cleanup schedule is active. |
