# Release verification

Last checkpoint: **5 December 2026**. This checklist separates completed evidence from acceptance tests still needed before a public release.

## Completed evidence

| Check                          | Result and scope                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automated suite                | 41 tests passed across database, API, token, validation, and worker cases.                                                                              |
| Types and builds               | Clean lockfile install. Frontend/API type checks and production builds passed on Node.js 22.                                                            |
| Dependency audit               | `npm audit` reported zero known vulnerabilities at audit time.                                                                                          |
| Development providers          | Clerk and Supabase configured; both migrations applied.                                                                                                 |
| Earlier browser pass           | Signup/sign-in, persisted locker/link, PDF/PNG uploads, image/PDF previews, and original PDF download verified.                                         |
| Earlier mobile pass            | 390 px layout, light and dark modes, search/filter states, fullscreen PDF preview, and drawer Tab/Escape/focus behaviour verified.                      |
| Local browser audit            | Mobile landing, dark presets, reduced motion, a locker deep link, late upload completion during navigation, and PDF rendering passed with fixtures.    |
| Post-migration provider checks | New columns and privileged batch function confirmed. Anonymous upload grants denied; private API and cleanup requests without credentials returned 401. |

The earlier provider-backed UI checks preceded the security hardening. A repeat pass with live Clerk and Supabase remains pending.

## Automated regression coverage

Run from the repository root, without real provider environment values:

```bash
npm run check
```

The database suite applies both actual migrations to embedded PostgreSQL. Only extension installation differs, and test fixtures stand in for Supabase auth/storage schemas. It checks ownership isolation, forbidden writes and privileged RPCs, pending quotas, metadata verification, expiry/restoration, cleanup claims, record limits, and counters.

API tests model Clerk authentication and check owner-bound signing, expiry limits, unauthorized access, request throttling, and cleanup response status. Worker/token tests cover safe deletion deadlines, provider failures, failed finalization, and capped responses across 1,100 materials.

PGlite uses one connection. These tests do not establish hosted concurrency behaviour, live Clerk flows, actual provider upload limits, or scheduler execution.

## Required live checks

### Authentication and ownership

- [ ] Repeat signup, verification, sign-in, password recovery, account controls, logout, and expired-session behaviour.
- [ ] Use two separate accounts and confirm that lockers/materials remain isolated.
- [ ] Request another account's IDs through the API and verify that reads and mutations are denied.
- [ ] Confirm that direct owner Storage signing/upload/read requests are denied and API-authorized URLs work.

### Lockers and materials

- [ ] Create, rename, and extend a locker; verify its exact local expiry and visible timezone.
- [ ] Upload every supported format; preview images/PDFs and download Word documents.
- [ ] Mark up an uploaded PDF, download an annotated copy, and confirm the original is unchanged.
- [ ] Verify multiple-file selection, drag and drop, progress, network failure, and retry.
- [ ] Attempt a 21 MiB file and concurrent reservations exceeding the account allowance.
- [ ] Check that an upload requires the full temporary 20 MiB reservation and verification releases the excess.
- [ ] Save/edit HTTP/HTTPS links and reject unsupported schemes.
- [ ] Search by filename/title, filter by label/type, and clear no-results states.

### Lifecycle and cleanup

Use disposable fixtures in a dedicated test environment for destructive or accelerated-date tests.

- [ ] Keep a tab open across a near-term expiry; confirm the UI and API deny material access.
- [ ] Move a locker to Trash and restore it with a new future expiry inside its recovery window.
- [ ] Confirm that old issued read URLs stop working by their expiry deadline.
- [ ] Verify removed material is unavailable immediately while bytes may remain charged during the token-safety hold.
- [ ] Verify cleanup with the browser closed after the schedule is activated.
- [ ] Induce a Storage deletion failure and verify retained records plus later successful retry.
- [ ] Exercise restore/cleanup contention with concurrent hosted requests.
- [ ] Confirm queue progress, aggregate cleanup logs, and actual object deletion.

### Interface and deployment

- [ ] Repeat mobile layouts, light and all three dark presets, theme persistence, keyboard focus, Escape, and navigation after hardening.
- [ ] Deploy the frontend and API with exact origin configuration and server-only secrets.
- [ ] Open deployed deep links directly, including `/app/trash` and a locker detail route.
- [ ] Verify signup/login and private file flows on the deployed URLs.
- [ ] Register the cleanup job and inspect its HTTP responses as well as Cron run records.
- [ ] Add verified deployed links, real screenshots, and optional demo-video media to the project documentation.

## Release completion

The public release is ready when the deployed application supports the complete persisted locker lifecycle, scheduled cleanup is verified, and the required live checks above pass. A passing local build or health endpoint alone does not establish release readiness.
