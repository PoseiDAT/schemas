---
title: Requirements
description: The rules that a journal API must follow for journals, for the lifecycle of an entry, and for validation.
---

This page gives the behavior that a journal API must have.
A journal API that follows these rules conforms.
The rules do not depend on a transport or a technology.
They define operations and rules. They do not define routes, verbs, status codes, or storage designs.

Each rule has an identifier: J for journals, E for the lifecycle of an entry, and V for validation.
The [conformance samples](/journal-api/conformance-samples/) refer to these identifiers.

A rule with "must" is a requirement. A strong recommendation starts with "We recommend that".
In these rules, "reject" means two things: the operation has no effect on the stored data, and the caller gets an error that identifies the violated rule.

## Journals

### J1. Administrative provisioning

Only administrative processes outside the client API create, change, and remove journals.
A client must be able to retrieve the journals that it has access to.
A client must not be able to create, change, or delete a journal through the API.

### J2. Journal identity

Each journal has a UUID as its identifier.
This identifier never changes, and no other journal ever gets it.

### J3. Derived vessel identity

The vessel details of a journal come from the latest revision of the [`vessel-registration`](/reference/entry/vessel-registration/) entry of that journal.
The journal does not store the vessel details as separate attributes.

If a journal has no `vessel-registration` entry yet, the journal API must show the vessel details as explicitly unavailable, with a defined placeholder.
In that case, the journal API must not give an error.
It must also not give empty strings that a reader can take for real values.

## Entry lifecycle

### E1. Submission

One write operation accepts an entry of any entry type that the journal API implements.
[The journal and its entries](/explanation/journal-and-entries/) lists the entry types.

The client supplies the full entry document.
The document includes `entry_id`, a UUID of version 4, and `revision`, a time in UTC in the RFC 3339 format.
The journal API must not silently change a submitted value.
It must store an entry as submitted, or it must reject the entry.

### E2. Append-only correction

There is no operation that updates an entry in place.
A correction is a new submission of the same `entry_id` with a strictly newer `revision`.
The journal API keeps all revisions permanently.
A read of one entry returns its latest revision.
The full revision history of an entry must also be retrievable.

### E3. Duplicate revision

The journal API must reject a submission with an `entry_id` and `revision` pair that already exists.
The journal API must reject it with the same payload and with a different payload.

### E4. No back-dating

The journal API must reject a submission with a `revision` that is older than the newest stored revision of that `entry_id`.

### E5. Immutability

After any stored revision of an entry has `immutable: true`, the journal API must reject each further submission for that `entry_id`.

Entries of the type [`device-measurement`](/reference/entry/device-measurement/) are always immutable.
The journal API must reject a `device-measurement` submission with `immutable: false`.
A measurement records a physical observation, so nobody ever corrects it.

### E6. Singleton entry types

A journal holds at most one `equipment-inventory` entry and at most one `vessel-registration` entry.
A submission of one of these two types can have an `entry_id` that differs from the existing entry of that type in the same journal.
The journal API must reject such a submission.

New revisions of the existing entry stay allowed, within the rules [E2](#e2-append-only-correction) to [E5](#e5-immutability).

### E7. Archiving

The delete operation archives. It marks all revisions of the entry as archived, and it removes nothing.

By default, reads and listings leave out archived entries.
A read of an archived entry must be distinguishable from a read of an entry that never existed.
A caller must be able to explicitly request that listings and revision histories include archived entries.
The journal API must reject the archiving of an entry that is already archived.

## Validation

### V1. Schema validation

Each submitted entry must validate against the [published PoseiDAT JSON Schema](/reference/) (draft-07) for its `entry_type`.
The journal API must apply this validation before any lifecycle rule.
The journal API must reject a submission with an unknown `entry_type`.
Any validator technology is acceptable, as long as the outcome matches validation against the published schemas.

### V2. Structured validation errors

A schema-validation rejection must report enough structured detail for the caller to find each offending field.
At minimum, the detail must give the path of the field and the violated constraint.
The rejection must not report only a generic failure message.

### V3. Distinguishable failures

In the error report, lifecycle and authorization rejections must be distinguishable from schema-validation rejections ([V1](#v1-schema-validation)).
The lifecycle rejections are those of the rules [E3](#e3-duplicate-revision) to [E7](#e7-archiving).
The access rules on the [Recommended capabilities](/journal-api/recommended-capabilities/) page are optional.
If a journal API implements them, their rejections are authorization rejections.

### V4. Rejected-payload retention

This rule is a recommendation.
The journal API that the PoseiDAT maintainers operate keeps each payload that fails schema validation, together with its validation errors, for diagnostics.
We recommend that you consider the same practice for your journal API.
A journal API conforms without it.

## What is deliberately not specified

- Transport and representation: the implementer chooses the routes, verbs, status codes, envelopes, pagination mechanics, and content negotiation.
  Some journal APIs also want the routes of the optional [Recommended HTTP interface](/journal-api/http-interface/), for example to support the on-board uploader.
  These journal APIs follow that page.
- Trip state: the journal API stores entries. It does not enforce the sequence of a trip, for example that an arrival comes after a departure.
  The producer of the data is responsible for a consistent trip narrative.
- Regulatory reporting: the submission of data to the authorities (ERS) is outside the journal API.
- Leniency: the journal API must not convert a submitted value, and it must not fill in a default value.
  If a client leaves out an optional field such as `entry_datetime`, the journal API must store the entry without that field.
  If a submitted value violates a rule, the journal API must reject the submission. It must not repair the value.

## Related pages

- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Conformance samples](/journal-api/conformance-samples/) gives sample entries with their expected outcomes.
- [Revisions and archiving](/explanation/revisions-and-archiving/) explains revisions and archiving.
