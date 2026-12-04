# HTTP API

All routes start with `/api`. Dates are ISO 8601 timestamps with an offset. Locker/material IDs are UUIDs. The web client constructs requests in `apps/web/src/api.ts`.

## Authentication

Private routes require a Clerk session token in `Authorization: Bearer <token>`. The API verifies the session and permitted frontend origin, then uses the caller's identity for Supabase row-level security. An ID in a URL does not grant access to another account's data.

The public health endpoint does not require a session. The internal cleanup endpoint uses its own scheduler secret instead of a Clerk token. Browser CORS requests must use an exact origin listed in `FRONTEND_ORIGINS`.

## Endpoints

### Health

| Method | Path      | Response                                                                                                                |
| ------ | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/health` | `{ "ok": true, "configured": true }`, with `configured` reflecting whether the required provider variables are present. |

Health does not check database migrations, credentials against the provider, or scheduler activity.

### Lockers

| Method  | Path                     | Body                  | Result                                                                                                        |
| ------- | ------------------------ | --------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/lockers`               | None                  | `{ lockers, usageBytes, limitBytes, serverTime }`; includes owned locker metadata for active and Trash views. |
| `POST`  | `/lockers`               | `{ name, expiresAt }` | `201` and the created locker.                                                                                 |
| `PATCH` | `/lockers/:id`           | `{ name }`            | Renamed locker.                                                                                               |
| `POST`  | `/lockers/:id/extend`    | `{ expiresAt }`       | Updated locker; expiry must be later than its existing expiry.                                                |
| `POST`  | `/lockers/:id/trash`     | None                  | Locker with a manual Trash timestamp.                                                                         |
| `POST`  | `/lockers/:id/restore`   | `{ expiresAt }`       | Restored locker with a future expiry.                                                                         |
| `GET`   | `/lockers/:id/materials` | None                  | `{ locker, materials, serverTime }`; only for an active owned locker.                                         |

Names contain 1–80 characters after trimming. Creation requires a future expiry. Restoration requires an open recovery window and no permanent-cleanup claim.

Example creation body:

```json
{
  "name": "Machine Learning",
  "expiresAt": "2027-01-15T18:00:00+05:30"
}
```

Choose an expiry that is still in the future when sending a real request.

### Materials

| Method   | Path                      | Body                               | Result                                                                                         |
| -------- | ------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `POST`   | `/lockers/:id/links`      | `{ name, url, label? }`            | `201` and the saved link.                                                                      |
| `POST`   | `/lockers/:id/uploads`    | `{ name, size, mimeType, label? }` | `201` with `{ material, signedUrl }`.                                                          |
| `POST`   | `/materials/:id/complete` | None                               | Material after verifying stored size and MIME type.                                            |
| `PATCH`  | `/materials/:id`          | `{ name, label?, url? }`           | Updated material. Include `url` when editing a saved link.                                     |
| `DELETE` | `/materials/:id`          | None                               | `{ removed: true, cleanupPending }`; `202` when physical cleanup is deferred, otherwise `200`. |
| `GET`    | `/materials/:id/access`   | None                               | `{ url, expiresIn }` for a file preview. Add `?download=true` for attachment behaviour.        |

Labels are `Notes`, `PYQ`, `Cheatsheet`, `Revision`, or `Important`; `null` or an omitted label clears/leaves no label. A saved link title is limited to 160 characters at creation; upload names and material updates accept up to 180. URLs must use HTTP/HTTPS and fit the database's 4,096-character limit.

File/link creation must target an active owned locker. File access is unavailable for expired, trashed, deleting, or unverified material. The access endpoint is for files; saved links already contain their ordinary website URL.

Example link body:

```json
{
  "name": "Revision reference",
  "url": "https://example.com/notes",
  "label": "Revision"
}
```

Example upload reservation:

```json
{
  "name": "revision.pdf",
  "size": 102400,
  "mimeType": "application/pdf",
  "label": "Notes"
}
```

### Upload sequence

1. Ask the API for an upload reservation. It reserves 20 MiB of account allowance and issues a one-time signing grant for the owner.
2. Send the file directly to the returned signed URL with `PUT`, the matching `Content-Type`, and overwrite disabled. The URL is a bearer capability; keep it out of logs and committed files.
3. Call `/materials/:id/complete` after Storage accepts the bytes. The database verifies the object's actual metadata before marking it ready and reducing the reservation to its declared/verified size.
4. On failure, remove the reservation through the material endpoint. The object/record remain eligible for later cleanup after the token-safety hold.

A reservation can issue one URL; this does not make the provider URL single-use. Token replay is constrained by its expiry, fixed path, disabled overwrite, and retaining the object until safe deletion. The frontend retries a failed upload using a fresh reservation.

The upload and file-access responses use `Cache-Control: no-store`. File-access URL lifetimes are bounded by the locker expiry and 60 seconds. The server checks the provider token's expiry before exposing it.

### Internal cleanup

`POST /api/internal/cleanup` requires `Authorization: Bearer <CLEANUP_SECRET>`. Its body may be `{}`. This route is intended for the scheduler and uses the server-only privileged Storage client.

The response contains `lockersRemoved`, `materialsRemoved`, `failed`, and `pending` aggregate counters. `pending` reports unfinished work encountered by the bounded run; it is not a count of every queued item in the database.

| Status | Meaning                                                  |
| ------ | -------------------------------------------------------- |
| `200`  | No reported failures or pending locker work in this run. |
| `202`  | Work remains for a later run.                            |
| `401`  | Invalid or missing cleanup credentials.                  |
| `503`  | Cleanup configuration or provider work failed.           |

## Errors

Error responses use this shape:

```json
{
  "code": "LOCKER_EXPIRED",
  "message": "This locker has expired or moved to Trash."
}
```

| Status | Common causes                                                                                 |
| ------ | --------------------------------------------------------------------------------------------- |
| `400`  | Invalid input, unsupported file declaration, upload mismatch, invalid expiry or URL.          |
| `401`  | Missing/expired session or invalid cleanup secret.                                            |
| `403`  | Unapproved browser origin.                                                                    |
| `404`  | Item missing or unavailable to the caller.                                                    |
| `409`  | Expired locker, closed recovery window, cleanup claim, record limit, or invalid action/state. |
| `413`  | Account storage allowance cannot cover the required reservation.                              |
| `429`  | Request or creation limit reached; the response includes `Retry-After: 60`.                   |
| `503`  | Provider/configuration failure; retry when the service is available.                          |

Quota and creation rules also run inside the database functions. Calling the Data API directly does not bypass those checks. See [security notes](SECURITY.md) for limits and trust boundaries.
