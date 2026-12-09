---
title: Recommended HTTP interface
description: The recommended routes, status codes, and retry behavior for a journal API over HTTP.
---

This interface is a recommendation, not a requirement.
The rules on the [Requirements](/journal-api/requirements/) page are transport-neutral: conformance does not require any particular routes, verbs, or status codes.
This page describes the recommended way to offer a journal API over HTTP.

A journal API that follows this interface works unchanged with client tooling built for it, in particular the on-board uploader: the buffered journal uploader installed on vessels, which submits entries to the route `POST /journals/entries` with bearer authorization.
Mirror the contract on this page, and that tooling needs only a base URL and a token to point at your server.

This page is a summary of the interface, not a full API specification.
Response documents are described by their shape, and anything not listed here (header details, the wording of error messages, documentation endpoints) is not part of the interface.

## Conventions

- All request and response bodies are JSON (`Content-Type: application/json`).
- Query parameters are camelCase, and timestamps in queries and bodies are UTC, in the ISO 8601 (RFC 3339) format.
- List routes paginate with `limit` (default 10) and `skip` (default 0) and respond with the envelope `{ "items": [...], "limit": n, "skip": n, "total": n }`.
- Sorting uses `sortBy` plus `sortDirection` (`ascending` or `descending`, default `descending`).
- Errors use the envelope `{ "code": <number>, "message": <string>, "error"?: <detail> }`, where `code` repeats the HTTP status.
- The `message` for 401 responses is always `"Unauthorized"`. The `error` field carries structured detail such as validation issues, and it may be absent.
- The exact wording of a message is not part of the interface.

## Authentication

Every route except `GET /system/version` requires a bearer token:

```http
Authorization: Bearer <token>
```

The recommended approach is that the server operator issues one long-lived token per client, outside the API, for example a JSON Web Token (JWT).
There is no route to log in, to get a token, or to refresh a token.

The on-board uploader treats its token as an opaque configured string and never inspects it, so a server may accept any bearer credential that it can validate.
Issuing and distributing tokens is an operational concern of the server operator.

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

Vessel systems buffer entries locally (the connection at sea is intermittent) and upload them one at a time when a link is available.
To accept these uploads, a server follows this contract for the route `POST /journals/entries`:

- Request: `POST /journals/entries` with a JSON body containing exactly one PoseiDAT entry document, which is the [entry envelope](/reference/core/base-entry/) plus the fields of its entry type. The request is authorized as in [Authentication](#authentication).
- Success: status 200 with `{ "code": 200, "message": <string>, "warning": <string[]> }`. The `warning` array carries non-fatal notices and may be empty.
  Older services use it for legacy lenient behavior that is outside the rules (see [What is deliberately not specified](/journal-api/requirements/#what-is-deliberately-not-specified)), so a server that follows the rules can always return an empty array.
- Failure: the error envelope of [Conventions](#conventions), with these status codes:

| Status | Meaning | Rule |
| --- | --- | --- |
| 400 | A duplicate revision, or a revision older than the newest stored one | [E3](/journal-api/requirements/#e3-duplicate-revision), [E4](/journal-api/requirements/#e4-no-back-dating) |
| 401 | A missing or invalid token | |
| 403 | The client has no write grant for this entry type | [A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) |
| 404 | The journal is unknown or not accessible to this client | [A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants), [J1](/journal-api/requirements/#j1-administrative-provisioning) |
| 409 | A second singleton entry (`vessel-registration`, `equipment-inventory`) | [E6](/journal-api/requirements/#e6-singleton-entry-types) |
| 422 | Schema validation failed, and `error.issues` lists the offending fields | [V1](/journal-api/requirements/#v1-schema-validation), [V2](/journal-api/requirements/#v2-structured-validation-errors) |
| 423 | The entry is immutable, and no further revisions are accepted | [E5](/journal-api/requirements/#e5-immutability) |
| 500 | An unexpected server error | |

## Retry behavior for buffered clients

Every 4xx status in the table above is permanent for that payload: resubmitting it unchanged fails in the same way, so buffered clients park or drop such entries rather than retry them.
Network failures and 5xx responses are transient and are retried with backoff.

Because duplicates are detected on the pair of `entry_id` and `revision` ([rule E3](/journal-api/requirements/#e3-duplicate-revision)), at-least-once upload (sending the same entry one or more times) is safe.
An entry that was stored but whose response was lost is answered with status 400 on retry, which a buffered client treats as already delivered.

## What your server does not need to copy

- Interactive API documentation endpoints.
- The texts of error and warning messages: clients rely on the status codes, not on the wording.
- Token internals, such as JWT claims and signing (see [Authentication](#authentication)).
- CORS and response-formatting behavior.

## Related pages

- [Requirements](/journal-api/requirements/) gives the rules behind each status code.
- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Conformance samples](/journal-api/conformance-samples/) gives sample entries to submit to your server.
