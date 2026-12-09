---
title: Recommended capabilities
description: Query and access-control capabilities, highly recommended for a journal API that serves external consumers.
---

The capabilities on this page are not required for a journal API as such.
An internal-only journal API, where every caller is fully trusted and the data volumes are known, may omit them.
They are highly recommended for any journal API that serves external consumers.

When a journal API provides these capabilities, it should follow the rules on this page, so that its behavior stays predictable for data consumers.
Each rule has an identifier: Q for queries and A for access control.

## Entry queries

### Q1. Scoped listing

Entry listings are scoped to a single journal.
Within that scope, the caller can filter by:

- a time range on the activity time of the entry
- the entry type (every implemented entry type must be filterable)
- the device identifier (for `device-measurement` entries)

The caller can also paginate and sort the results.
Parameter names, pagination mechanics, and sort fields are the implementer's choice.
The capabilities are what matters.

### Q2. Revision semantics in reads

Listings return every revision as a separate item: a listing is the history of the journal, not its current state.
A single-entry read returns only the latest revision.
Archived entries are excluded from both, unless the caller explicitly requests them ([rule E7](/journal-api/requirements/#e7-archiving)).

## Access control

### A1. Authenticated clients with per-journal grants

Callers are authenticated clients.
Each client is granted access per journal.
A client can only see the journals that it holds a grant for, and a journal without a grant behaves for that client as if it does not exist.

### A2. Entry-type allowlists

Each grant carries two independent allowlists of entry types, one for reading and one for writing.
Each allowlist has one of three states:

1. Unrestricted: the client may read (or write) every entry type.
2. Fully blocked: the client may read (or write) no entry type at all.
3. Restricted: the client may read (or write) only the listed entry types.

Read restrictions filter listings and block single-entry reads.
Write restrictions reject submissions and archive operations for entry types outside the allowlist.

### A3. Mechanism is free, revocation is not

The authentication technology (tokens, mTLS, API keys, and so on) is the implementer's choice.
Whatever the mechanism, it must be possible to deactivate a client so that all of its access ends, without deleting the history of its grants.

## Access control and the required rules

Under [rule V3](/journal-api/requirements/#v3-distinguishable-failures), access-control rejections count as lifecycle and authorization failures.
A caller must be able to tell "this submission is forbidden for you" apart from "this submission is invalid".

A journal API should take care that access control does not leak whether a journal exists.
A client without a read grant for a journal should receive the same answer for "the journal exists but is not yours" and "the journal does not exist".

## Related pages

- [Requirements](/journal-api/requirements/) gives the required behavior of a journal API.
- [Conformance samples](/journal-api/conformance-samples/) gives a test scenario for access control.
- [Recommended HTTP interface](/journal-api/http-interface/) gives the status codes for these rules over HTTP.
