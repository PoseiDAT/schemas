---
title: Design principles
description: The rules and recommendations that the PoseiDAT schemas follow.
sidebar:
  order: 4
---

These principles guide the PoseiDAT schemas, and they will evolve as the project continues.
An implementation that consumes the data must respect the principles that the data follows: JSON Schema draft 7, reference by identifier, referential integrity, the append-only journal, UTC times in the RFC 3339 format, UUIDs of version 4 for identifiers, and the unit in each property description.

## Rules

- Each schema must be a [JSON Schema](https://json-schema.org) document of draft 7, and schemas refer to each other by an absolute `$id` URL in the namespace `https://poseidat.org/schema/`.
- All dates and times must be in UTC, as strings in the RFC 3339 format.
- All identifiers must be UUIDs of version 4.
- All schema properties must have a description.
  Where a property has a unit of measurement, its description states the unit, for example kg, meters, m/s, or minutes.
- Unit tests must cover every schema.
- Refer to an entity by its identifier, and never copy it: data is not duplicated between entries.
  For example, a [Device measurement](/reference/entry/device-measurement/) entry refers to its source device by an identifier, rather than holding a copy of the device details.
- An identifier that has been referenced is never removed.
  This keeps the references in the [journal](/reference/core/journal/) valid (referential integrity).
  Archiving removes nothing ([rule E7](/journal-api/requirements/#e7-archiving)), so the references to an archived entry stay valid too.
- A journal is unique to one vessel, and a vessel has exactly one journal.
- A journal is append only: it only grows. A correction is a new revision, and a deletion is archiving.
  The `archived` flag belongs to the storage, and it is deliberately not a property of a schema.

## Recommendations

Where you can, unit tests should also cover validation errors.

[Revisions and archiving](/explanation/revisions-and-archiving/) explains what archiving means in a journal.

## Species codes

The species code of a catch (the `code` of a [fishing catch](/reference/core/fishing-catch/)) is free text in the current schemas, annotated only with the mappings to the ERS dialects.
The recommended codes are the alpha-3 species codes of the FAO ASFIS list, for example `SOL` for common sole, `PLE` for European plaice, and `COD` for Atlantic cod.
With these codes, catch data stays interoperable across implementations and with scientific data sets.

## Related pages

- [The standards behind PoseiDAT](/explanation/standards/) explains the standards that the schemas use.
- [Glossary and standards](/glossary/) lists the sources of these standards.
