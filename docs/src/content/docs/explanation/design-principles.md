---
title: Design principles
description: The rules and recommendations that the PoseiDAT schemas follow.
sidebar:
  order: 4
---

These principles guide the PoseiDAT schemas. They will change as the project continues.

## Rules

- Each schema must be a [JSON Schema](https://json-schema.org) document of draft 7.
- All dates and times must be in UTC.
- All dates and times must be strings in the RFC 3339 format.
- All schema properties must have a description.
- Unit tests must cover every schema.
- Never remove or archive an identifier that something refers to. This rule keeps the references in the [journal](/reference/core/journal/) valid (referential integrity).
- A journal is unique to one vessel. If the owner of the vessel changes, that can be a reason for a new journal for the same vessel.

## Recommendations

Follow these where you can:

- If a property has a unit of measurement, give the unit in the property description.
- Let unit tests cover validation errors.
- Use UUID version 4 for identifiers.
- Do not copy an entity. Refer to it by its identifier.
  For example, a [Device measurement](/reference/entry/device-measurement/) entry refers to its source device by an identifier. It does not hold a copy of the device details.

[Revisions and archiving](/explanation/revisions-and-archiving/) explains what archiving means in a journal.
