---
title: Recommended capabilities
description: How to filter journal entries, retrieve revisions, and control which journals and entry types each client can access.
---

We strongly recommend these capabilities if your journal API serves external clients. For example, a research team might need to read position measurements from one vessel without seeing its catch reports or changing any entries.

These capabilities are optional for conformance. An internal service with trusted clients and a predictable volume of data may not need them. If you offer them, your API should follow the rules below. Rules starting with **Q** cover queries and those starting with **A** cover access control.

## Entry queries

### Q1. Scoped listing

Each request lists entries from one journal. Within that journal, clients can filter by:

- **Time range:** when the activity took place, not when the server received the entry.
- **Entry type:** the filter must support every implemented entry type.
- **Device ID:** for `device-measurement` entries, the `device_id` of the device that produced the reading.

Clients can also sort the results and request one page at a time. You choose the parameter names, how pagination works, and which fields clients can sort by.

### Q2. Revision semantics in reads

A listing returns each revision as a separate item. A request for one entry returns only its latest revision.

For example, if the crew corrects a catch weight from 320 kg to 302 kg, the listing shows both revisions. A request for the fishing activity by `entry_id` returns the revision with 302 kg.

Both operations exclude archived entries by default. Clients can explicitly include archived entries in listings and revision histories ([rule E7](/journal-api/requirements/#e7-archiving)).

## Access control

### A1. Authenticated clients with per-journal grants

Authenticate each client and grant access separately for each journal. A **grant** describes one client’s permissions for one journal.

Clients can see only the journals they have a grant for. Without a grant, the client gets the same response as it would for a journal that doesn’t exist.

### A2. Entry-type allowlists

Each grant has two independent lists of permitted entry types, called **allowlists**. One controls reads and the other controls writes. Each has three possible settings:

- **Unrestricted:** allow all entry types.
- **Fully blocked:** allow no entry types.
- **Restricted:** allow only the listed entry types.

If a client can’t read an entry type, the API hides those entries from listings and blocks requests to read them individually. If the client can’t write that type, the API rejects both submissions and archive requests.

For the research team, restrict the read allowlist to `device-measurement` and block all writes. This grants access to all device measurements in the journal, not just positions. A query filter narrows the results, not the client’s permissions.

### A3. Mechanism is free, revocation is not

You can authenticate clients with tokens, mutual TLS (mTLS), API keys, or another method. Whatever you choose, you must be able to deactivate a client. Deactivation ends all of that client’s access without deleting its grant history.

## Access control and the required rules

Under [rule V3](/journal-api/requirements/#v3-distinguishable-failures), clients must be able to tell whether the API rejected a submission because they lacked permission or because the document failed schema validation.

The API should avoid revealing whether a journal exists to clients without read access. For example, the [recommended HTTP interface](/journal-api/http-interface/#the-uploader-contract) returns HTTP 404 both for an unknown journal and for one the client can’t access.

## Related pages

- Review the [requirements for conformance](/journal-api/requirements/).
- Try the [access control scenario](/journal-api/conformance-samples/#access-control-scenario) with a restricted client.
- Look up query parameters and status codes in the [Recommended HTTP interface](/journal-api/http-interface/).
