---
title: Requirements
description: Rules for managing journals, accepting and revising entries, archiving records, and reporting validation errors.
---

These rules define how a conforming journal API behaves. They apply regardless of how clients connect or where you store the data.

The [conformance samples](/journal-api/conformance-samples/) refer to rules by ID. The first letter tells you which section to look in: [journals](#journals) (J), [entry lifecycle](#entry-lifecycle) (E), or [validation](#validation) (V).

- **Must** marks a requirement for conformance.
- **Should** marks a strong recommendation.
- **Reject** means the operation leaves the stored journal data unchanged and the caller receives an error identifying the rule that failed.

## Journals

### J1. Administrative provisioning

Only administrative processes outside the client-facing API can create, modify, or remove journals.
Clients must be able to retrieve the journals they have access to. They must not be able to create, modify, or delete journals through the API.

### J2. Journal identity

Each journal has a permanent UUID. Never change it or reuse it for another journal.

### J3. Derived vessel identity

Use the latest revision of the journal’s [`vessel-registration`](/reference/entry/vessel-registration/) entry as the source of vessel details. Don’t store those details separately on the journal.

Until the first registration arrives, the API must use a defined placeholder that explicitly marks the vessel details as unavailable. It must not return an error or substitute empty strings that a client could mistake for real values.

## Entry lifecycle

### E1. Submission

The API provides a single write operation for all [implemented entry types](/explanation/journal-and-entries/#entry-schemas-in-the-package).
The client supplies the complete entry document, including `entry_id` (a version 4 UUID) and `revision` (an RFC 3339 timestamp in UTC).

The API must either store the document exactly as submitted or reject it. It must not convert values, repair invalid data, or fill in defaults. For example, if the client omits the optional `entry_datetime` field, the stored entry must omit it too. The only exception is the `immutable` field of a device measurement ([E5](#e5-immutability)).

### E2. Append-only correction

The API has no operation for updating an entry in place. To correct an entry, the client submits a complete document with the same `entry_id` and a strictly later `revision` timestamp.

The API must retain every revision permanently. A request for a single entry returns its latest revision. Clients must also be able to retrieve the entry’s full revision history.

### E3. Duplicate revision

If the API already has a revision with the same `entry_id` and `revision`, it must reject the submission. This applies even if the client changed other fields.

### E4. No back-dating

The API must reject a submission if its `revision` is earlier than the latest stored revision for that `entry_id`. Compare revisions of the same entry, not timestamps across the whole journal.

### E5. Immutability

Once the API stores a revision with `immutable: true`, it must reject every subsequent submission for that `entry_id`.

A [`device-measurement`](/reference/entry/device-measurement/) records what a device reported at a particular moment. It’s always immutable, except for a measurement of type `SCALE`. If a client submits any other type with `immutable: false`, the API must do one of the following:

- Reject the submission, even the first one for that `entry_id`.
- Store the entry with `immutable: true` and tell the client about the change, for example in a warning.

A `SCALE` measurement can have `immutable: false`. The API must accept it, and later revisions of it too. For example, a revision can add the tow that the catch came from. Once a revision has `immutable: true`, the first rule applies.

### E6. Singleton entry types

A journal can have at most one `equipment-inventory` entry and one `vessel-registration` entry. If the journal already has an entry of either type, the API must reject a submission of that same type with a different `entry_id`.

The limit applies to entries, not revisions. Clients can submit new revisions of the existing entry under [E2](#e2-append-only-correction) through [E5](#e5-immutability).

### E7. Archiving

Deleting an entry archives all its revisions without removing any data. The API must reject a second request to archive the same entry.

By default, reads and listings exclude archived entries. Clients must be able to:

- Distinguish a response for an archived entry from one for an entry that never existed.
- Explicitly include archived entries in listings and revision histories.

### E8. Tow references

The `tow_entry_id` of a [scale](/reference/core/measurement/scale/) measurement refers to a [`fishing-activity`](/reference/entry/fishing-activity/) entry. The schema only checks that it’s a UUID.

The API should check that the entry exists in the same journal and is a `fishing-activity`. If it isn’t there yet, the API must not reject the measurement for that reason, because entries can arrive in any order. It should store the measurement and tell the client, for example in a warning.

## Validation

### V1. Schema validation

Before applying any lifecycle rule, the API must validate the submitted document against the [published PoseiDAT JSON Schema](/reference/) (draft-07) for its `entry_type`. It must reject unknown entry types and documents that fail validation.

You can use any validator that produces the same results as the published schemas.

### V2. Structured validation errors

When schema validation fails, the API must return structured details for every offending field. At a minimum, include the field’s path and the constraint it violated. A generic error message isn’t enough.

### V3. Distinguishable failures

Clients must be able to distinguish a schema validation error ([V1](#v1-schema-validation)) from either of these failures:

- A lifecycle rule prevented the operation ([E3](#e3-duplicate-revision) through [E7](#e7-archiving)).
- The client lacked permission, if the API implements the [recommended access controls](/journal-api/recommended-capabilities/#access-control).

### V4. Rejected-payload retention

You should consider keeping submissions that fail schema validation alongside their validation errors. The PoseiDAT maintainers do this so they can inspect the exact document that failed. Retaining rejected submissions is optional.

## What is deliberately not specified

- **Transport and representation.** You choose the routes, methods, status codes, response envelopes, pagination, and content negotiation. For compatibility with the on-board uploader, follow the [Recommended HTTP interface](/journal-api/http-interface/).
- **Trip sequence.** The API stores entries without enforcing the order of events. The data producer is responsible for keeping the trip consistent, for example by checking that arrival follows departure.
- **Regulatory reporting.** Submitting reports to the authorities through the Electronic Recording and Reporting System (ERS) is outside the scope of a journal API.

## Related pages

- Review the [recommended capabilities](/journal-api/recommended-capabilities/) for queries and access control.
- Test your implementation with the [conformance samples](/journal-api/conformance-samples/).
- See [Revisions and archiving](/explanation/revisions-and-archiving/) for examples of corrections and archived entries.
