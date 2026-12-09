---
title: Requirements
description: The behavior that a journal API must implement to conform, in rules for journals, the entry lifecycle, and validation.
---

This page defines the behavior that a journal API must implement to conform.
The requirements are transport- and technology-neutral: they define operations and rules, not routes, verbs, status codes, or storage designs.
Each rule has an identifier (J for journals, E for the entry lifecycle, V for validation), which the [conformance samples](/journal-api/conformance-samples/) refer to.

Terminology: **must** rules are required for conformance; **should** rules are strong recommendations.
"Reject" means that the operation has no effect on stored data and that the caller receives an error that identifies the violated rule.

## Journals

### J1. Administrative provisioning

Journals are created, modified, and removed only through administrative processes outside the client-facing API.
A client must be able to retrieve the journals that it has access to, and must not be able to create, modify, or delete a journal through the API.

### J2. Journal identity

Each journal is identified by a UUID that never changes and is never reused.

### J3. Derived vessel identity

The vessel details of a journal are derived from the latest revision of the [`vessel-registration`](/reference/entry/vessel-registration/) entry of that journal.
They are not stored as separate journal attributes.

When a journal has no `vessel-registration` entry yet, the journal API must represent the vessel details as explicitly unavailable (a defined placeholder).
It must not represent them as an error, and not as empty strings that could pass for real values.

## Entry lifecycle

### E1. Submission

A single write operation accepts an entry of any implemented entry type.
[The journal and its entries](/explanation/journal-and-entries/) lists the entry types.

The client supplies the full entry document, including `entry_id` (a UUID of version 4) and `revision` (a UTC time in the RFC 3339 format).
The journal API must not silently modify any submitted value: an entry is stored as submitted, or it is rejected.

### E2. Append-only correction

There is no operation that updates an entry in place.
A correction is a resubmission of the same `entry_id` with a strictly newer `revision`.
All revisions are retained permanently.
A read of a single entry returns its latest revision, and the full revision history of an entry must also be retrievable.

### E3. Duplicate revision

A submission whose `entry_id` and `revision` pair already exists must be rejected, regardless of whether the payload differs.

### E4. No back-dating

A submission whose `revision` is older than the newest stored revision of that `entry_id` must be rejected.

### E5. Immutability

Once any stored revision of an entry has `immutable: true`, every further submission for that `entry_id` must be rejected.

Entries of the type [`device-measurement`](/reference/entry/device-measurement/) are always immutable: a `device-measurement` submission with `immutable: false` must be rejected.
Measurements record physical observations and are never corrected.

### E6. Singleton entry types

A journal holds at most one `equipment-inventory` entry and at most one `vessel-registration` entry.
A submission of one of these types whose `entry_id` differs from an existing entry of the same type in the same journal must be rejected.

New revisions of the existing entry remain allowed, subject to the rules [E2](#e2-append-only-correction) to [E5](#e5-immutability).

### E7. Archiving

The delete operation archives: it marks all revisions of the entry as archived and removes nothing.

Archived entries are excluded from reads and listings by default.
A read of an archived entry must be distinguishable from a read of an entry that never existed.
A caller must be able to explicitly request that archived entries be included in listings and revision history.
Archiving an entry that is already archived must be rejected.

## Validation

### V1. Schema validation

Every submitted entry must validate against the [published PoseiDAT JSON Schema](/reference/) (draft-07) for its `entry_type` before any lifecycle rule is applied.
A submission with an unknown `entry_type` must be rejected.
Any validator technology is acceptable, as long as the outcome matches validation against the published schemas.

### V2. Structured validation errors

A schema-validation rejection must report enough structured detail for the caller to locate every offending field, not just a generic failure message.
At minimum, the detail must give the path of the field and the violated constraint.

### V3. Distinguishable failures

Lifecycle and authorization rejections must be distinguishable from schema-validation rejections ([V1](#v1-schema-validation)) in the error reporting.
The lifecycle rejections are those of the rules [E3](#e3-duplicate-revision) to [E7](#e7-archiving).
The authorization rejections are those of the access rules on the [Recommended capabilities](/journal-api/recommended-capabilities/) page, when a journal API implements them.

### V4. Rejected-payload retention

This rule is a recommendation.
The journal API that the PoseiDAT maintainers operate retains schema-rejected payloads together with their validation errors, for diagnostics.
A journal API should consider doing the same; it is not required for conformance.

## What is deliberately not specified

- Transport and representation: routes, verbs, status codes, envelopes, pagination mechanics, and content negotiation are the implementer's choice.
  A journal API that additionally wants the routes of the [Recommended HTTP interface](/journal-api/http-interface/), for example to support the on-board uploader, follows that page.
- Trip state: the journal API stores entries. It does not enforce the sequence of a trip, for example that an arrival follows a departure.
  The consistency of the trip narrative is the concern of the data producer.
- Regulatory reporting: submitting data to the authorities (ERS) is outside the journal API.
- Leniency: the journal API must not convert submitted values or fill in default values.
  If a client omits an optional field such as `entry_datetime`, the entry is stored without it.
  If a submitted value violates a rule, the submission is rejected rather than repaired.

## Related pages

- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Conformance samples](/journal-api/conformance-samples/) gives sample entries with their expected outcomes.
- [Revisions and archiving](/explanation/revisions-and-archiving/) explains revisions and archiving.
