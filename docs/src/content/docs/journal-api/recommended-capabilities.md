---
title: Recommended capabilities
description: The rules for queries and for access control that we recommend for a journal API with external consumers.
---

A journal API does not need the capabilities on this page to conform.
If a journal API is only internal, every caller has full trust, and the data volumes are known, it can leave them out.
We strongly recommend that a journal API that serves external consumers provides them.

If a journal API provides these capabilities, we recommend that it follows the rules on this page.
Its behavior then stays predictable for data consumers.
Each rule has an identifier: Q for queries and A for access control.

## Entry queries

### Q1. Scoped listing

A listing of entries covers one journal.
Within that journal, the caller can filter by:

- a time range on the activity time of the entry
- the entry type, and each implemented entry type must be filterable
- the device identifier, for `device-measurement` entries

The caller can also paginate and sort the results.
The implementer chooses the parameter names, the pagination mechanics, and the sort fields.
The capabilities are what matters.

### Q2. Revision semantics in reads

A listing returns each revision as a separate item.
A listing is the history of the journal, not its current state.
A read of one entry returns only the latest revision.
Unless the caller explicitly requests archived entries, a listing and a read leave them out ([rule E7](/journal-api/requirements/#e7-archiving)).

## Access control

### A1. Authenticated clients with per-journal grants

Callers are authenticated clients.
A client gets access to each journal separately, through a grant for that journal.
A client can only see the journals for which it holds a grant.
For that client, a journal without a grant behaves like a journal that does not exist.

### A2. Entry-type allowlists

Each grant has two independent allowlists of entry types: one for reading and one for writing.
Each allowlist has one of three states:

1. Unrestricted: the client can read (or write) every entry type.
2. Fully blocked: the client can read (or write) no entry type at all.
3. Restricted: the client can read (or write) only the listed entry types.

Read restrictions filter listings and block the read of a single entry.
Write restrictions reject submissions and archive operations for entry types outside the allowlist.

### A3. Mechanism is free, revocation is not

The implementer chooses the authentication technology, for example tokens, mTLS, or API keys.
With any mechanism, it must be possible to deactivate a client.
The deactivation must end all access of the client, and it must not delete the history of its grants.

## Access control and the required rules

Under [rule V3](/journal-api/requirements/#v3-distinguishable-failures), access control rejections count as lifecycle and authorization failures.
A caller must be able to tell "this submission is forbidden for you" apart from "this submission is invalid".

We recommend that access control does not leak whether a journal exists.
We recommend that a client without a read grant for a journal gets one answer for two cases: "the journal exists but is not yours" and "the journal does not exist".

## Related pages

- [Requirements](/journal-api/requirements/) gives the rules that every journal API must follow.
- [Conformance samples](/journal-api/conformance-samples/) gives a test scenario for access control.
- [Recommended HTTP interface](/journal-api/http-interface/) gives the status codes for these rules over HTTP.
