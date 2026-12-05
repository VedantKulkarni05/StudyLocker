# Security design and audit record

These notes describe the implemented controls and their verification limits. They are not an independent certification or a guarantee that the application has no vulnerabilities.

## Trust boundaries

- **Browser:** receives Clerk's publishable key, its session token, owned application data, and narrowly scoped signed Storage URLs. Privileged provider keys stay on the server.
- **Express API:** verifies Clerk sessions and allowed frontend origins. User database operations forward the verified session token, so PostgreSQL row-level security applies.
- **PostgreSQL:** derives ownership from the verified JWT subject. Direct writes to application tables are not granted to authenticated users. Exposed mutation functions validate ownership, state, and limits with fixed search paths.
- **Storage:** uses a private bucket. A restrictive policy blocks direct authenticated read, upload, and signing operations for this bucket. The server alone signs capabilities after authorization.
- **Scheduler:** authenticates to the cleanup endpoint using a dedicated secret of at least 32 characters, compared in constant time. Vault holds its copy of the credential.

The privileged Supabase key is used for signing and deletion/cleanup. Those paths must retain their ownership checks or scheduler-secret verification. Public/anonymous roles cannot invoke privileged upload-grant or cleanup functions.

## Upload quota and token safety

An unverified file reserves the full 20 MiB bucket maximum, regardless of its declared size. A caller cannot reserve one byte and leave a 20 MiB object charged as one byte. Verification compares stored size and MIME type with the reservation, rejects missing/mismatched metadata, and releases excess allowance only after success.

Each reservation can authorize one signed upload URL through a server-only, owner-bound function. Authenticated users cannot renew grants directly. Overwrite is disabled. The provider URL remains a bearer capability until it expires; it is not a single-use token.

A verified object remains in Storage until its cleanup hold ends, even when it has been hidden from the workspace. Keeping the object prevents an old upload URL from recreating it after early physical deletion. The hold is three hours from upload authorization, allowing the provider's two-hour token lifetime plus safety margin. The API also checks the returned token expiry against that hold and rejects capabilities that do not fit.

The migration places a three-hour hold on existing files to drain legacy upload grants. Pending/unverified deleting files retain their full reservation until cleanup; verified files retain their actual byte charge. Cleanup records are removed only after object deletion succeeds.

## Read access and expiry

The API checks material ownership through RLS and verifies that its parent locker is active before issuing a file-access URL. URLs last at most 60 seconds, are bounded by natural locker expiry, and have their actual provider token deadline checked before being returned.

Already issued URLs cannot be instantly revoked by logout or manual Trash. Permission changes also cannot revoke download URLs issued before the security migration. Such URLs expire or stop working when their object is deleted. Files already downloaded to a device remain there.

Locker expiry is enforced independently of Cron. Physical deletion requires an active scheduler and successful provider calls.

## Resource and request limits

| Control                          | Limit                                                       |
| -------------------------------- | ----------------------------------------------------------- |
| File size                        | 20 MiB                                                      |
| Account storage                  | 100 MiB, including reservations, Trash, and queued deletion |
| Lockers per account              | 50                                                          |
| Materials per account            | 500                                                         |
| Materials per locker             | 200                                                         |
| Locker creation                  | 10 per account per minute                                   |
| Material creation                | 60 per account per minute                                   |
| Private application API requests | 120 per account per minute                                  |

Record limits include pending/deleting data and Trash. Account-specific transaction advisory locks serialize creation and quota reservations. Atomic PostgreSQL counters enforce successful creation limits even through direct RPC calls; users cannot modify those counters or call their internal helper. The API uses a separate database-backed counter, shared across server instances, and returns 429 with a retry hint.

These controls do not replace provider protection against unauthenticated traffic, repeated invalid requests, new-account abuse, or infrastructure-level denial of service.

## Cleanup and recovery

Restoration and permanent cleanup lock the same locker row. A persisted cleanup claim prevents restoration while objects are being deleted. Provider failures retain records for retry.

Cleanup selects at most 50 records per batch, removes stored objects, and finalizes those records before selecting the next batch. Removing finalized rows advances the queue even if the provider returns fewer rows than requested. Invocation time/item budgets bound the work. Unfinished locker work is reported with HTTP 202; failures return HTTP 503.

The worker and regression tests cover partial deletion, failed finalization, and capped responses. Hosted multi-connection contention still needs live verification.

## Audit fixes — 5 December 2026

| Finding                                    | Implemented fix                                                                   | Regression evidence                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Declared-size quota bypass                 | Reserve 20 MiB until stored metadata is verified.                                 | Five one-byte declarations exhaust the 100 MiB pending budget; a sixth is rejected.         |
| Upload token outliving its deletion record | API-only one-time grants, fresh cleanup deadlines, and delayed physical deletion. | Owner binding, non-renewal, retained objects/tombstones, and provider token deadline tests. |
| Direct signing bypassing read expiry       | Deny direct owner Storage access/signing; sign through the authorized API.        | Owner Storage reads are denied; API tests check expiry clamping and inaccessible material.  |
| Unbounded locker/link creation             | Database record caps and distributed creation/request counters.                   | Zero-byte links, Trash counts, per-account limits, and forbidden counter manipulation.      |
| Cleanup stranded by response limits        | Consume small batches and report unfinished finalization.                         | Real SQL batch advancement and a 1,100-material capped-response worker scenario.            |

The follow-up migration is [`202612050002_security_hardening.sql`](../supabase/migrations/202612050002_security_hardening.sql). It has been applied to the current development database.

## Verification and remaining limits

At the latest checkpoint, 41 tests, TypeScript checks, and builds passed. The dependency audit reported no known npm vulnerabilities at audit time; rerun `npm audit` when dependencies change. Hosted read-only checks confirmed the migrated columns and privileged batch function, denied anonymous grant access, and confirmed 401 responses for unauthenticated private API and cleanup requests.

API unit tests model Clerk authentication. Embedded PostgreSQL tests use fixture auth/storage schemas and one connection. Real two-account provider tests, concurrent hosted races, and the full post-migration UI flow remain on the [release checklist](RELEASE.md).

File validation checks extension, MIME type, bucket limits, and stored metadata. It does not scan for malware or establish that document contents are safe. EmbedPDF renders and annotates PDFs in the browser using app-hosted engine assets. Annotated copies download from the browser; Word documents are downloaded for the user's own reader.

## Before publishing configuration

Environment files, Clerk local state, agent/runtime credentials, dependencies, build output, and logs are excluded by `.gitignore`; only blank `.env.example` templates belong in the repository. Keep the workspace lockfile committed for reproducible installation. Ignore rules do not remove files that were already committed.
