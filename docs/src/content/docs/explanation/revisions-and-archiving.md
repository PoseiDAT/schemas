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
After a revision with `immutable: true`, the journal API must reject each further revision of that entry.
A [device measurement](/explanation/journal-and-entries/#measurements) is always immutable ([rule E5](/journal-api/requirements/#e5-immutability)).
Catch data can mostly be replaced, so that you can correct it.

A journal API has no operation that changes an entry in place ([rule E2](/journal-api/requirements/#e2-append-only-correction)).
To update an entry, add a new entry to the journal with the same identifier and a newer revision.
The revision is based on the creation date and time of the entry.
The [Base entry](/reference/core/base-entry/) schema holds this time in the `revision` property, as a date and time in UTC in the RFC 3339 format.
The entry identifier (`entry_id`) and the revision together identify one revision of an entry.

A new revision must be newer than the newest stored revision of the entry.
The journal API rejects a revision with an older time ([rule E4](/journal-api/requirements/#e4-no-back-dating)).
It also rejects a revision that it already has, with the same content or with other content ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).

A journal holds at most one `vessel-registration` entry and at most one `equipment-inventory` entry.
New revisions of that one entry are allowed.
The journal API rejects a second entry of the same type with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).

If several systems create revisions of the same entry, this approach reduces concurrency problems.
It also gives a natural sort order by time.

A new revision does not change the original entry. It replaces the original entry.
The original entry always stays part of the journal.

## Archiving entries

The journal is append only, so it does not support the removal of an entry.
Instead, journal server implementations have an `archived` flag. The flag marks an entry as obsolete.
The delete operation of a journal API archives: it marks all revisions of the entry as archived, and it removes nothing ([rule E7](/journal-api/requirements/#e7-archiving)).
By default, reads and listings leave out archived entries.
A caller can explicitly ask that listings and revision histories include archived entries.
A read of one archived entry does not give the entry. Its answer differs from the answer for an entry that never existed.
The journal API rejects the archiving of an entry that is already archived.

The `archived` flag is not a property in the entry schema.
It is a characteristic of the storage system (the database) that holds the entries.
Archiving does not change the data of the original entry, because journal entries are append only.

An export to an external system can skip the archived entries.
The journal API itself never deletes data.
For the integrity of the journal and for audits, we recommend that a physical deletion is only an explicit administrative decision.
[Operate a journal API](/explanation/operate-a-journal-api/#durability-and-audits) gives more advice about it.

## Related pages

- [Requirements](/journal-api/requirements/#entry-lifecycle) gives the rules for the lifecycle of an entry.
- [Correct an entry](/tutorials/correct-an-entry/) is a lesson that writes a new revision of an entry.
- [Correct an entry](/how-to/correct-an-entry/) is the short recipe for a correction, with the answers of a journal API.
- [Remove an entry](/how-to/remove-an-entry/) shows how to archive an entry and how to read an archived entry.
- [Store entries and read the latest revision](/how-to/store-entries/) shows how to keep revisions in a store.
