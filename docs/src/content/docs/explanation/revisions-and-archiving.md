---
title: Revisions and archiving
description: How a PoseiDAT journal changes an entry without changing the past, and how it hides an obsolete entry.
sidebar:
  order: 3
---

A PoseiDAT [journal](/reference/core/journal/) is _append only_: you can add to it, but you cannot change what is already in it.
This page explains how you correct an [entry](/reference/core/base-entry/) and how you mark an entry as obsolete.

## Revisions

An older entry cannot change, but a newer revision can replace it.
A revision is a new version of the same entry.

By default, a newer revision can replace any entry.
The exception is an entry that is marked as `immutable`.
Sensor data is usually immutable.
Catch data can mostly be replaced, so that you can correct it.

To update an entry, add a new entry to the journal with the same identifier and a newer revision.
The revision is based on the creation date and time of the entry.
The [Base entry](/reference/core/base-entry/) schema holds this time in the `revision` property, as an RFC 3339 date and time.
The entry identifier (`entry_id`) and the revision together identify one revision of an entry.

If several systems create revisions of the same entry, this approach reduces concurrency problems.
It also gives a natural sort order by time.

A new revision does not change the original entry. It replaces the original entry.
The original entry always stays part of the journal.

## Archiving entries

The journal is append only, so it does not support the removal of an entry.
Instead, journal server implementations have an `archived` flag. The flag marks an entry as obsolete.

The `archived` flag is not a property in the entry schema.
It is a characteristic of the storage system (the database) that holds the entries.
Archiving does not change the data of the original entry, because journal entries are append only.

An export to an external system can skip the archived entries.
But for the integrity of the journal and for audits, we recommend that you do not delete any information.

## Related pages

- [Correct an entry](/tutorials/correct-an-entry/) is a lesson that writes a new revision of an entry.
- [Store entries and read the latest revision](/how-to/store-entries/) shows how to keep revisions in a store.
