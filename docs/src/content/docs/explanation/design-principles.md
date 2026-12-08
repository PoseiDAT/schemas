---
title: Design principles
description: The rules and recommendations that the PoseiDAT schemas follow.
sidebar:
  order: 4
---

These principles guide the PoseiDAT schemas. They will change as the project continues.
An implementation that consumes the data must respect these principles.

## Rules

- Each schema must be a [JSON Schema](https://json-schema.org) document of draft 7.
- Schemas refer to each other by an absolute `$id` URL in the namespace `https://poseidat.org/schema/`.
- All dates and times must be in UTC.
- All dates and times must be strings in the RFC 3339 format.
- All identifiers must be UUIDs of version 4.
- All schema properties must have a description.
- If a property has a unit of measurement, the property description must give the unit, for example kg, meters, m/s, or minutes.
- Unit tests must cover every schema.
- Do not copy an entity. Refer to it by its identifier.
  For example, a [Device measurement](/reference/entry/device-measurement/) entry refers to its source device by an identifier. It does not hold a copy of the device details.
- Never remove an identifier that something refers to. This rule keeps the references in the [journal](/reference/core/journal/) valid (referential integrity).
  Archiving removes nothing ([rule E7](/journal-api/requirements/#e7-archiving)), so the references to an archived entry stay valid.
- A journal is unique to one vessel. A vessel has exactly one journal.
- A journal is append only: it only grows. A correction is a new revision, and a deletion is archiving.
  The `archived` flag belongs to the storage. It is deliberately not a property of a schema.

## Recommendations

Follow these where you can:

- Let unit tests cover validation errors.

[Revisions and archiving](/explanation/revisions-and-archiving/) explains what archiving means in a journal.

## Species codes

The species code of a catch (the `code` of a [fishing catch](/reference/core/fishing-catch/)) is a free text in the schemas.
The schema gives only the mappings to the ERS dialects.
We recommend that you use the alpha-3 species codes of the FAO ASFIS list.
For example, `SOL` is common sole, `PLE` is European plaice, and `COD` is Atlantic cod.
With these codes, catch data from different systems and from scientific data sets fits together.

## Related pages

- [The standards behind PoseiDAT](/explanation/standards/) explains the standards that the schemas use.
- [Glossary and standards](/glossary/) lists the sources of these standards.
