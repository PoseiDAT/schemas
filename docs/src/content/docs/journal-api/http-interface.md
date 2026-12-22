---
title: Recommended HTTP interface
description: HTTP routes, authentication, response formats, and retry behavior for clients such as the on-board uploader.
---

Use this interface if you want existing HTTP clients to work with your journal API. For example, to connect a vessel’s on-board uploader to a compatible server, you only need to configure the base URL and a bearer token.

The interface is a recommendation. The [requirements for conformance](/journal-api/requirements/) don’t prescribe a transport, routes, methods, or status codes.

This page summarizes the routes and response formats rather than specifying every detail. You can choose how to handle anything it doesn’t cover.

## Conventions

- **Bodies:** Use JSON for requests and responses (`Content-Type: application/json`).
- **Parameters and timestamps:** Use camelCase for query parameters. Write timestamps in UTC using RFC 3339 (ISO 8601) in both queries and bodies.
- **Pagination:** `limit` sets the page size (default `10`) and `skip` sets how many items to skip (default `0`). List routes return `{ "items": [...], "limit": n, "skip": n, "total": n }`.
- **Sorting:** Choose a field with `sortBy`. Set `sortDirection` to `ascending` or `descending`. The default is `descending`.
- **Errors:** Return `{ "code": <number>, "message": <string>, "error"?: <detail> }`. The `code` matches the HTTP status. The optional `error` field carries structured details such as validation issues.
- **Messages:** For HTTP 401, `message` is always `"Unauthorized"`. For other responses, you choose the wording.

## Authentication

Every route except `GET /system/version` requires a bearer token:

```http
Authorization: Bearer <token>
```

The server operator issues and distributes tokens outside the API. There are no routes for logging in, requesting a token, or refreshing one.

The PoseiDAT maintainers issue one long-lived JSON Web Token (JWT) per client. Your server can use any bearer credential it can validate. The on-board uploader sends the configured token as a string without inspecting its contents.

## Routes

| Method and path | Behavior |
| --- | --- |
| `GET /journals` | Lists the journals the client can access. Each item has the same fields as a single journal response. |
| `GET /journals/{journalId}` | Returns the journal ID, creation and update times, and current vessel details. Until the first vessel registration, the API uses `"UNAVAILABLE"` placeholders for those details ([J3](/journal-api/requirements/#j3-derived-vessel-identity)). |
| `POST /journals/entries` | Submits one new entry or a new revision of an existing entry. See [The uploader contract](#the-uploader-contract). |
| `GET /journals/entries` | Lists entries for the required `journalId`. Each revision appears as a separate, unmodified entry document ([Q2](/journal-api/recommended-capabilities/#q2-revision-semantics-in-reads)). |
| `GET /journals/entries/{entryId}` | Returns the latest revision. Returns 404 for an unknown entry and 410 for an archived entry. |
| `GET /journals/entries/{entryId}/revisions` | Returns one page of the entry’s revision history. Supports `includeArchived`. |
| `DELETE /journals/entries/{entryId}` | Archives all revisions of the entry ([E7](/journal-api/requirements/#e7-archiving)). Returns 404 for an unknown entry and 410 if it’s already archived. |
| `GET /system/version` | Checks that the service is running. Returns `name`, `version`, `uptime`, and `uptime_iso` without requiring authentication. |

Both journal and entry listings support [pagination and sorting](#conventions). The available filters and sort fields depend on the route:

- `GET /journals`: Set `sortBy` to `created_at`, `updated_at`, or `identifier`.
- `GET /journals/entries`: In addition to `journalId`, you can pass `startDate`, `endDate`, `entryType`, `deviceId`, and `includeArchived`. Set `sortBy` to `created_at`, `entry_type`, `entry_datetime`, `updated_at`, or `remarks`.

## The uploader contract

The on-board uploader queues entries while the vessel is offline. When the connection returns, it submits them one at a time to `POST /journals/entries`.

**Request.** Send the [bearer token](#authentication) in the `Authorization` header. The JSON body contains exactly one complete PoseiDAT entry, including the [shared entry fields](/reference/core/base-entry/) and the fields specific to its type.

**Success.** Return HTTP 200 with `{ "code": 200, "message": <string>, "warning": <string[]> }`. Include the `warning` array even when it’s empty. It holds non-fatal notices.

Use a warning in these cases:

- The API stored a device measurement as immutable, although the client submitted `immutable: false` ([E5](/journal-api/requirements/#e5-immutability)).
- The API can’t find the fishing activity that `tow_entry_id` refers to ([E8](/journal-api/requirements/#e8-tow-references)).

Some older services also use warnings to report other changes they made to incoming data. A conforming API [stores the entry as submitted or rejects it](/journal-api/requirements/#e1-submission).

**Failure.** Use the [error response format](#conventions) with one of these status codes:

| Status | Meaning | Rule |
| --- | --- | --- |
| 400 | The revision already exists or is older than the latest stored revision for this entry. | [E3](/journal-api/requirements/#e3-duplicate-revision), [E4](/journal-api/requirements/#e4-no-back-dating) |
| 401 | The token is missing or invalid. | |
| 403 | The client can’t write entries of this type. | [A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) |
| 404 | The journal doesn’t exist or the client can’t access it. | [A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants), [J1](/journal-api/requirements/#j1-administrative-provisioning) |
| 409 | The journal already has an entry of the same singleton type (`vessel-registration` or `equipment-inventory`) with a different `entry_id`. | [E6](/journal-api/requirements/#e6-singleton-entry-types) |
| 422 | Schema validation failed. `error.issues` identifies the fields and constraints involved. | [V1](/journal-api/requirements/#v1-schema-validation), [V2](/journal-api/requirements/#v2-structured-validation-errors) |
| 423 | The entry is immutable, or the API rejects a device measurement with `immutable: false`. This doesn’t apply to type `SCALE`. | [E5](/journal-api/requirements/#e5-immutability) |
| 500 | The server encountered an unexpected error. | |

## Retry behavior for buffered clients

If the connection drops after the server stores an entry, the uploader may never receive the success response. It can safely resend the same document: the server recognizes the `entry_id` and `revision` pair and rejects the duplicate with HTTP 400 ([E3](/journal-api/requirements/#e3-duplicate-revision)).

Buffered clients use the following retry policy for submissions:

- **Network failures and 5xx responses:** Retry the same submission with backoff.
- **4xx responses in the table above:** Stop retrying that payload. Set it aside for review or drop it from the queue.

The uploader treats a 400 on an unchanged retry as “already delivered.” A 400 alone doesn’t prove that the server stored a correction. The server also returns 400 for older revisions and for changed data with a previously used revision timestamp. If you’re unsure which version the server stored, fetch the entry by ID.

## What your server does not need to copy

- Interactive documentation endpoints.
- Exact error or warning text, except for the [401 message](#conventions). Clients rely on status codes.
- The maintainers’ token format, JWT claims, or signing method (see [Authentication](#authentication)).
- Cross-origin resource sharing (CORS) settings or formatting details such as JSON indentation.

## Related pages

- Look up the [requirements](/journal-api/requirements/) behind submission and validation errors.
- Review the [recommended capabilities](/journal-api/recommended-capabilities/) for queries and access control.
- Submit the [conformance samples](/journal-api/conformance-samples/) to test your server’s responses.
