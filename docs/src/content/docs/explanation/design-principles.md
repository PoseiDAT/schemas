---
title: Design principles
description: How to write PoseiDAT schemas and what your application needs to check beyond schema validation.
sidebar:
  order: 4
---

A catch weight of `300` passes schema validation whether you meant kilograms or pounds. PoseiDAT expects kilograms.
Your application needs to check what the schema can’t, from units of measurement to references between entries.

## Rules

When you write a schema:

- Use [JSON Schema](https://json-schema.org) draft 7. Give each schema an absolute `$id` URL under `https://poseidat.org/schema/` and use that URL in `$ref` when you reference it.
- Describe every property. For measurements, include the unit in the description, such as kg, meters, m/s, or minutes.
- Cover every schema with unit tests.

When you produce or consume journal data:

- Use UUID v4 for PoseiDAT identifiers and RFC 3339 strings in UTC for timestamps. Even with format checks enabled, `uuid` doesn’t require version 4 and `date-time` accepts nonzero offsets.
- Use the units in the property descriptions. A validator can check that a value is a number, but it can’t tell which unit you used.
- Refer to an entity by its identifier instead of copying its details into each entry. For example, the `device_id` of a [device measurement](/reference/entry/device-measurement/) should identify a device in the equipment inventory. Validating the measurement alone can’t tell you whether that device exists.

When you store a [journal](/reference/core/journal/):

- Keep exactly one journal per vessel. Each journal belongs to just one vessel.
- Keep the journal append-only. To correct an entry, add a revision. To withdraw it, archive it. The `archived` flag belongs in storage, not in the entry schema.
- Keep referenced identifiers so that older entries still point to the right records. This is called *referential integrity*. Archiving preserves those references because it doesn’t remove any revisions ([rule E7](/journal-api/requirements/#e7-archiving)).

See [Revisions and archiving](/explanation/revisions-and-archiving/) for how to handle corrections and withdrawals.

## Recommendations

Where possible, test examples that should fail validation as well as those that should pass.

## Species codes

The [Fishing catch](/reference/core/fishing-catch/) schema requires a `code` string but doesn’t check it against a species list.
The ERS mappings in its description identify the reporting fields, not the allowed values.

We recommend the FAO ASFIS alpha-3 codes, such as `SOL` for common sole, `PLE` for European plaice, and `COD` for Atlantic cod.
Using the same codes makes it easier to match catches across journals and scientific datasets.

## Related pages

- [The standards behind PoseiDAT](/explanation/standards/) shows where each standard applies.
- [Glossary and standards](/glossary/) links to the original specifications.
