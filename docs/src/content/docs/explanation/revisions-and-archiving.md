---
title: Revisions and archiving
description: How a journal keeps the original record when you correct an entry or archive it.
sidebar:
  order: 3
---

Suppose the crew reports 320 kg of plaice, then discovers the catch weighed 302 kg. A reader needs the corrected weight, but an auditor may also need to know what the crew originally reported.

A PoseiDAT [journal](/reference/core/journal/) keeps both records. It’s **append-only**: correcting an [entry](/reference/core/base-entry/) adds a revision, and archiving it changes whether it appears in default reads. Neither operation rewrites the original document.

## Revisions

A revision is a complete version of an entry. In the catch example, the client submits the whole entry again with the corrected weight. The `entry_id` stays the same, but the client sets `revision` to a later time. Together, those two fields identify a particular version of the entry.

After the correction, a request for the entry returns the latest revision, with a weight of 302 kg. The history still shows both 320 kg and 302 kg. A journal API must retain every revision permanently and make the full history available. There’s no operation to update an entry in place ([rule E2](/journal-api/requirements/#e2-append-only-correction)).

The client sets the [base entry’s](/reference/core/base-entry/) `revision` field to an RFC 3339 timestamp in UTC. That timestamp determines which revision is newer, regardless of when the server receives it.

For a correction to be accepted, its timestamp must be later than the latest revision of that entry. The API rejects a timestamp that’s already been used for that `entry_id`, even if the contents differ ([rule E3](/journal-api/requirements/#e3-duplicate-revision)). It also rejects older revisions ([rule E4](/journal-api/requirements/#e4-no-back-dating)).

Timestamps put revisions in order, but they don’t prevent conflicting edits. Suppose two clients start with the original catch. One corrects the weight at 15:00. The other corrects the fishing area at 15:05, still using the original weight. If the API accepts both in that order, the latest revision shows 320 kg again. The history preserves both edits, but the API doesn’t merge them.

Most catch entries allow corrections. Once any stored revision has `immutable: true`, however, the API must reject every further submission for that `entry_id`. A [device measurement](/explanation/journal-and-entries/#measurements) is immutable because it records a physical observation. Only a `SCALE` measurement can accept revisions ([rule E5](/journal-api/requirements/#e5-immutability)).

Two entry types also have a limit per journal: there can be at most one `vessel-registration` and one `equipment-inventory` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)). The limit applies to entries, not revisions. A journal can hold years of inventory revisions under one `entry_id`, but the API must reject a second inventory with a different ID.

## Archiving entries

What if a GPS receiver reports a bad position? The measurement is immutable, so you can’t correct it. You can still archive it to keep it out of a routine export without losing the record of what the receiver reported.

That’s what the journal API’s delete operation does. It archives the entire entry, including every revision, and removes nothing ([rule E7](/journal-api/requirements/#e7-archiving)). The store tracks archive status separately, for example with an `archived` flag keyed by `entry_id`. The flag isn’t a property of the entry document.

By default, reads and listings exclude archived entries. A request for a single archived entry must return a different response from a request for an entry that never existed. Callers must also be able to include archived entries explicitly in listings and revision histories.

The API must reject a second attempt to archive the same entry. There’s no standard operation to undo an archive, and including archived entries in a query doesn’t restore them.

Archiving doesn’t change the permanent retention requirement. [Operate a journal API](/explanation/operate-a-journal-api/#durability-and-audits) discusses how to protect that history for audits.

## Related pages

- [Requirements](/journal-api/requirements/#entry-lifecycle) defines the entry lifecycle rules.
- The [Correct an entry tutorial](/tutorials/correct-an-entry/) walks through the catch weight example.
- The [Correct an entry guide](/how-to/correct-an-entry/) shows the requests and how to interpret the responses.
- [Remove an entry](/how-to/remove-an-entry/) shows how to archive a measurement and retrieve it later.
- [Store entries and read the latest revision](/how-to/store-entries/) covers storage and lookup in a sample receiver.
