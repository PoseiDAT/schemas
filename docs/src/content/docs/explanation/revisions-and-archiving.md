---
title: Revisions and archiving
description: How a PoseiDAT journal changes an entry without changing the past, and how it hides an obsolete entry.
sidebar:
  order: 3
---

A PoseiDAT [journal](/reference/core/journal/) is _append only_: you can add to it, but you cannot change what is already in it.
So how do you fix a mistake, or get rid of an entry that is no longer valid?
This page explains how you correct an [entry](/reference/core/base-entry/) with a new revision, and how you mark an entry as obsolete by archiving it.

## Revisions

An entry in the journal cannot change, but a newer revision can replace it.
A revision is a new version of the same entry.

By default, a newer revision can replace any entry.
The exception is an entry that is marked as `immutable`: once a stored revision of an entry has `immutable: true`, the journal API must reject every further revision of that entry.
A [device measurement](/explanation/journal-and-entries/#measurements) is always immutable, because it records a physical observation ([rule E5](/journal-api/requirements/#e5-immutability)).
Catch data, on the other hand, can mostly be replaced, so that you can correct it.

A journal API has no operation that changes an entry in place ([rule E2](/journal-api/requirements/#e2-append-only-correction)).
To correct an entry, you submit it again with the same identifier and a newer revision.
A read of the entry then gives the latest revision, and the full revision history of the entry must also be retrievable.

The revision is a timestamp that the client sets, normally the time at which it created that revision, and a newer timestamp supersedes older ones.
The [Base entry](/reference/core/base-entry/) schema holds this time in the `revision` property, as a date and time in UTC in the RFC 3339 format.
The entry identifier (`entry_id`) and the revision together identify one revision of an entry.

A few rules keep this history in order.
A new revision must be newer than the newest stored revision of the entry, so the journal API must reject a revision with an older time ([rule E4](/journal-api/requirements/#e4-no-back-dating)).
It must also reject a revision that it already has, whether the content is the same or not ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).
And because a journal holds at most one `vessel-registration` entry and at most one `equipment-inventory` entry, the journal API must reject a second entry of the same type with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).
New revisions of that one entry are still allowed.

Revisions based on time have two benefits.
When several systems create revisions of the same entry, they reduce concurrency problems, and they give the revisions a natural sort order by time.

Note that a new revision does not change the original entry: it replaces it.
The original entry always stays part of the journal.

## Archiving entries

Because the journal is append only, it does not support the removal of an entry.
Instead, journal server implementations have an `archived` flag, which marks an entry as obsolete.
The delete operation of a journal API archives: it marks all revisions of the entry as archived, and it removes nothing ([rule E7](/journal-api/requirements/#e7-archiving)).

By default, reads and listings leave out archived entries, but the entries are not gone.
A caller must be able to explicitly ask that listings and revision histories include archived entries.
A read of one archived entry does not give the entry, but its answer must be distinguishable from the answer for an entry that never existed.
Archiving an entry that is already archived must be rejected.

The `archived` flag is not a property in the entry schema.
It is a characteristic of the storage system (the database) that holds the entries, and archiving does not change the data of the original entry, because journal entries are append only.

An export to an external system can skip the archived entries, while the journal API itself never deletes data.
For the integrity of the journal and for audits, a physical deletion should only be an explicit, administrative decision.
[Operate a journal API](/explanation/operate-a-journal-api/#durability-and-audits) gives more advice about it.

## Related pages

- [Requirements](/journal-api/requirements/#entry-lifecycle) gives the rules for the lifecycle of an entry.
- [Correct an entry](/tutorials/correct-an-entry/) is a lesson that writes a new revision of an entry.
- [Correct an entry](/how-to/correct-an-entry/) is the short recipe for a correction, with the answers of a journal API.
- [Remove an entry](/how-to/remove-an-entry/) shows how to archive an entry and how to read an archived entry.
- [Store entries and read the latest revision](/how-to/store-entries/) shows how to keep revisions in a store.
