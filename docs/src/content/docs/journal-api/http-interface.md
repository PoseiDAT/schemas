---
title: Recommended HTTP interface
description: The routes, status codes, and retry behavior that we recommend for a journal API over HTTP.
---

This interface is a recommendation, not a requirement.
The rules on the [Requirements](/journal-api/requirements/) page do not ask for specific routes, verbs, or status codes.
This page gives the recommended way to offer a journal API over HTTP.

If your journal API follows this interface, existing client software works with it without a change.
For example, the on-board uploader then needs only a base URL and a token to use your server.
The on-board uploader is the client software on vessels.
It buffers entries and submits them to the route `POST /journals/entries` with bearer authorization.

This page is a summary of the interface, not a full API specification.
It describes the response documents by their shape.
Anything that is not on this page is not part of the interface, for example header details, the wording of error messages, and documentation endpoints.

## Conventions

- All request bodies and response bodies are JSON (`Content-Type: application/json`).
- Query parameters are in camelCase. Times in queries and in bodies are in UTC, in the ISO 8601 (RFC 3339) format.
- List routes paginate with `limit` (default 10) and `skip` (default 0). They respond with the envelope `{ "items": [...], "limit": n, "skip": n, "total": n }`.
- Sorting uses `sortBy` together with `sortDirection`. The values of `sortDirection` are `ascending` and `descending`, and the default is `descending`.
- Errors use the envelope `{ "code": <number>, "message": <string>, "error"?: <detail> }`. The `code` repeats the HTTP status.
- The `message` of a 401 response is always `"Unauthorized"`. The `error` field carries structured detail, such as validation issues, and it can be absent.
- The exact wording of a message is not part of the interface.

## Authentication

Every route except `GET /system/version` requires a bearer token:

```http
Authorization: Bearer <token>
```

The operator of the server issues one long-lived token for each client, outside the API.
An example of such a token is a JSON Web Token (JWT).
The interface has no route to log in, no route to get a token, and no route to refresh a token.

The on-board uploader treats its token as an opaque string from its configuration, and it never inspects the token.
A server can thus accept any bearer credential that it can validate.
The issue and the distribution of tokens are an operational task of the server operator.

## Routes

| Method and path | Purpose |
| --- | --- |
| `DELETE /journals/entries/{entryId}` | Archives an entry ([rule E7](/journal-api/requirements/#e7-archiving)). The status is 404 for an unknown entry and 410 for an entry that is already archived. |
| `GET /journals/entries` | Lists entries. The parameter `journalId` is required. The optional parameters are `startDate`, `endDate`, `entryType`, `deviceId`, `includeArchived`, the pagination parameters, and `sortBy`. The values of `sortBy` are `created_at`, `entry_type`, `entry_datetime`, `updated_at`, and `remarks`. The items are the raw entry documents, with all revisions ([rule Q2](/journal-api/recommended-capabilities/#q2-revision-semantics-in-reads)). |
| `GET /journals/entries/{entryId}` | Gives the latest revision of one entry. The status is 404 for an unknown entry and 410 for an archived entry. |
| `GET /journals/entries/{entryId}/revisions` | Gives the revision history of one entry, with pagination. The route supports `includeArchived`. |
| `GET /journals/{journalId}` | Gives one journal: its identifier, its created and updated times, and its current vessel details. Before a vessel registration exists, the vessel details are explicit `"UNAVAILABLE"` placeholders ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)). |
| `GET /journals` | Gives the journals that the caller has access to, in the same shape as the route above. The route supports pagination and `sortBy` with the values `created_at`, `updated_at`, and `identifier`. |
| `POST /journals/entries` | Submits an entry or a new revision of an entry. [The uploader contract](#the-uploader-contract) describes this route. |
| `GET /system/version` | A probe for liveness and version, without authentication. The response is `{ "name", "version", "uptime", "uptime_iso" }`. |

## The uploader contract

Vessel systems buffer entries locally, because the connection at sea is intermittent.
When a link is available, they upload the entries one at a time.
To accept these uploads, follow the contract of the route `POST /journals/entries`.

- Request: `POST /journals/entries` with a JSON body that holds exactly one PoseiDAT entry document. The document is the [entry envelope](/reference/core/base-entry/) plus the fields of its entry type. The request has the authorization of [Authentication](#authentication).
- Success: status 200 with `{ "code": 200, "message": <string>, "warning": <string[]> }`. The `warning` array carries notices that are not fatal, and it can be empty.
  The array exists for notices of older services about lenient behavior.
  The rules do not permit lenient behavior (see [What is deliberately not specified](/journal-api/requirements/#what-is-deliberately-not-specified)). A server that follows them can return an empty array each time.
- Failure: the error envelope of [Conventions](#conventions), with the status codes of this table.

| Status | Meaning | Rule |
| --- | --- | --- |
| 400 | A duplicate revision, or a revision that is older than the newest stored revision | [E3](/journal-api/requirements/#e3-duplicate-revision), [E4](/journal-api/requirements/#e4-no-back-dating) |
| 401 | A missing or invalid token | |
| 403 | The client has no write grant for this entry type | [A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) |
| 404 | The journal is unknown, or this client has no access to it | [A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants), [J1](/journal-api/requirements/#j1-administrative-provisioning) |
| 409 | A second singleton entry (`vessel-registration`, `equipment-inventory`) | [E6](/journal-api/requirements/#e6-singleton-entry-types) |
| 422 | Schema validation failed. The field `error.issues` lists the offending fields. | [V1](/journal-api/requirements/#v1-schema-validation), [V2](/journal-api/requirements/#v2-structured-validation-errors) |
| 423 | The entry is immutable. The journal API accepts no further revisions of it. | [E5](/journal-api/requirements/#e5-immutability) |
| 500 | An unexpected server error | |

## Retry behavior for buffered clients

Each 4xx status in the table above is permanent for that payload.
If a client submits the same payload again without a change, the submission fails in the same way.
A buffered client thus parks or drops such an entry. It does not retry the entry.

Network failures and 5xx statuses are transient.
A buffered client retries the entry later, with backoff.

The journal API detects a duplicate by the pair of `entry_id` and `revision` ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).
An upload of the same entry one or more times (at-least-once upload) is thus safe.
Sometimes the journal API stores an entry, but the response gets lost.
The retry of that entry then gets status 400, and a buffered client treats the entry as already delivered.

## What your server does not need to copy

- Interactive API documentation endpoints.
- The texts of error messages and warning messages. Clients use the status codes, not the wording.
- The internals of a token, such as JWT claims and signing. See [Authentication](#authentication).
- CORS behavior and the formatting of responses.

## Related pages

- [Requirements](/journal-api/requirements/) gives the rules behind each status code.
- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Conformance samples](/journal-api/conformance-samples/) gives sample entries to submit to your server.
