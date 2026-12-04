# Architecture and invariants

## Request flow

```mermaid
flowchart LR
  W[React web app] --> C[Clerk sign-in]
  W -->|Session token| A[Express API]
  A -->|Clerk token and RLS| D[Supabase PostgreSQL]
  A -->|Authorize upload or read| S[Private Supabase Storage]
  W -->|Signed upload URL| S
  Q[Supabase Cron and Vault] -->|Cleanup secret| A
  A -->|Server-only signing and cleanup| S
```

Clerk is the sole identity provider. Owner IDs are Clerk strings, not Supabase UUIDs. Ordinary database operations use the verified caller's Clerk token with Supabase Third-party Auth. The privileged storage key is used only on the server for URL signing and deletion/cleanup, after owner authorization or scheduler-secret verification. Authenticated users have no direct Storage read, upload, or signing permissions for this bucket; a restrictive policy also prevents another permissive policy from accidentally restoring them.

## Database boundary

Authenticated roles may read only their own lockers and ready materials in active lockers. Direct table writes are not granted; mutations go through narrowly scoped security-definer functions. Each function derives the actor from the verified JWT, validates ownership and lifecycle state, and uses a fixed search path.

`sl_material` serializes quota reservations with an account-specific transaction advisory lock. Pending and unverified deleting files reserve the full 20 MB bucket maximum, regardless of their declared size. Verification releases the excess reservation only when stored size/MIME match; verified objects retain their actual byte charge until cleanup. Trash counts too. A server-only, owner-bound database grant authorizes exactly one upload URL for a reserved path, with overwrite disabled; file size and MIME type are verified from Storage metadata before the material becomes ready.

Format validation checks the extension, MIME type, allowed bucket MIME types, and stored size/type. This release does not include antivirus scanning or semantic inspection of document contents.

## Locker lifecycle

An active locker has no manual Trash timestamp, no cleanup claim, and an expiry strictly later than the current server time. Otherwise it is unavailable for ordinary content operations.

- Natural expiry recovery deadline: `expires_at + 48 hours`.
- Manual Trash recovery deadline: `trashed_at + 48 hours`.
- Restoration requires ownership, a future expiry, an unended recovery window, and no cleanup claim.
- Cleanup takes a row lock and persists a claim before removing objects. Restoration uses the same row lock and rejects claimed lockers.
- Records are retained after partial storage failures. Repeating object deletion and finalization is safe.
- Cleanup processes bounded batches to fit a serverless invocation. Further due lockers are handled by subsequent runs.

Individual material removal makes it immediately unavailable and queues physical deletion. File objects and deletion records remain intact until three hours after the last permitted upload authorization (two-hour provider token plus one-hour safety margin). Keeping the existing object prevents token replay because overwrite is disabled. The token cannot be renewed. The security migration drains legacy upload grants for three hours as well. This can temporarily keep reserved bytes in the usage meter after removal. Abandoned reservations become eligible at the same deadline. Cleanup consumes batches of at most 50 records and finalizes their rows after successful object deletion; later batches progress even under a provider response cap. Each invocation stops after about 25 seconds or 1,000 items. Unfinished lockers are reported as pending (HTTP 202); failures return HTTP 503. Provider calls have a 10-second timeout.

Only the API may mint preview/download URLs after checking caller ownership through RLS and active locker state. URLs last at most 60 seconds and never extend past natural locker expiry. Already issued URLs cannot be instantly revoked by logout or manual Trash; the private bucket and short lifetime bound this access window. Material already downloaded to a device remains on that device. Removing signing permissions does not revoke URLs already issued before this migration; those expire or stop working when the object is deleted.

## HTTP API

All paths below are under `/api`. Private endpoints verify a Clerk session; the cleanup endpoint instead verifies its dedicated secret. Error bodies use `{code,message}` and do not expose provider internals.

| Method/path                    | Behaviour                                                                   |
| ------------------------------ | --------------------------------------------------------------------------- |
| `GET /health`                  | Configuration readiness without secrets                                     |
| `GET /lockers`                 | Owner's locker metadata, counts, usage, server time                         |
| `POST /lockers`                | Create `{name,expiresAt}`                                                   |
| `PATCH /lockers/:id`           | Rename `{name}`                                                             |
| `POST /lockers/:id/extend`     | Extend `{expiresAt}`                                                        |
| `POST /lockers/:id/trash`      | Begin manual 48-hour recovery period                                        |
| `POST /lockers/:id/restore`    | Restore with `{expiresAt}`                                                  |
| `GET /lockers/:id/materials`   | Ready materials from an active owned locker                                 |
| `POST /lockers/:id/links`      | Add `{name,url,label}`                                                      |
| `POST /lockers/:id/uploads`    | Reserve `{name,size,mimeType,label}` and issue upload URL                   |
| `POST /materials/:id/complete` | Verify stored size/type and finalize upload                                 |
| `PATCH /materials/:id`         | Update `{name,label,url?}`                                                  |
| `DELETE /materials/:id`        | Mark for deletion and attempt physical cleanup                              |
| `GET /materials/:id/access`    | Short-lived preview URL; `?download=true` sets attachment behaviour         |
| `POST /internal/cleanup`       | Claim due lockers, remove objects, finalize records, retry queued deletions |

Dates cross the API as ISO timestamps with offsets and are stored as `timestamptz`. The browser renders local time and labels the active timezone. Link targets are restricted to HTTP/HTTPS and opened without opener access.

## Abuse limits

PostgreSQL enforces 50 lockers per account, 500 total materials per account, and 200 materials per locker, including Trash/pending/deleting rows. The same per-account advisory lock serializes creation and quota decisions. Atomic database counters allow 10 locker creations and 60 material creations per UTC minute; direct RPC calls cannot bypass these counters or reset them. The Express API additionally checks a shared 120-request-per-account/minute counter, returning 429 with Retry-After. Provider-level protection remains relevant for unauthenticated traffic and new-account abuse.
