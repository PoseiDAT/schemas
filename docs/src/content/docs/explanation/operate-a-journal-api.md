---
title: Operate a journal API
description: Advice for running a journal API, on durability, security, client timestamps, scale, and data quality.
sidebar:
  order: 6
---

Everything on this page is operational guidance for a [journal API](/journal-api/), not a requirement: a journal API conforms without it.
The advice comes from running the journal API that the PoseiDAT maintainers operate, and each journal API sets its own service levels.

Each item links to the rules that it supports, on the [Requirements](/journal-api/requirements/) page and the [Recommended capabilities](/journal-api/recommended-capabilities/) page.

## Durability and audits

- Treat the revision history as an audit trail: store revisions durably and never rewrite them.
  The append-only rules [E2](/journal-api/requirements/#e2-append-only-correction) to [E5](/journal-api/requirements/#e5-immutability) only have value if the storage layer honors them.
- Retain archived entries indefinitely.
  Archiving ([rule E7](/journal-api/requirements/#e7-archiving)) exists precisely so that "deleted" data remains available for audits and disputes.
  A physical deletion should be an explicit, administrative decision (for example a decision about legal retention), never a side effect of an API request.
- Consider retaining rejected submissions with their validation errors ([rule V4](/journal-api/requirements/#v4-rejected-payload-retention)).
  In practice this is the fastest way to diagnose a misbehaving vessel system, since the invalid payload is otherwise lost the moment it is rejected.

## Security

- Serve the journal API exclusively over authenticated, encrypted transport.
  [Rule A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants) asks for authenticated clients.
- Prefer credentials that can expire and be rotated.
  Whatever the mechanism, rehearse revocation: deactivating a client ([rule A3](/journal-api/recommended-capabilities/#a3-mechanism-is-free-revocation-is-not)) should take effect immediately, not at the next credential renewal.
- Log administrative actions with who did what and when, for example the provisioning of a journal ([rule J1](/journal-api/requirements/#j1-administrative-provisioning)), a change of a grant ([rule A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists)), or the deactivation of a client.
  Those actions sit outside the audit trail of the journal API itself.

## Times from the client

Both `revision` and `entry_datetime` are set by the client ([rule E1](/journal-api/requirements/#e1-submission)), and vessel clocks drift.

- Consider recording a server-side receipt time alongside each stored revision, so that a dispute about the order of revisions can be resolved independently of the client clock.
- Guide the producers of data to synchronize the clocks of their vessel systems (GNSS time is readily available on board) and to always submit UTC, as the schemas require.
- Expect entries that arrive out of order: a vessel that was offline may upload days of entries in one batch.
  The no-back-dating rule ([E4](/journal-api/requirements/#e4-no-back-dating)) applies per entry, not across the journal, so do not reject a batch merely because the activity dates of its entries interleave.

## Availability and scale

- In practice, [device measurements](/explanation/journal-and-entries/#measurements) make up most of the data volume, because sensor streams produce orders of magnitude more entries than the events of a trip.
  Size the storage and the query paths for that skew: the filters on device and on time range in [rule Q1](/journal-api/recommended-capabilities/#q1-scoped-listing) exist because of it.
- The journal API is a system of record, not a real-time channel.
  If consumers need a delivery that pushes data to them, build it beside the journal API rather than into it.

## Data quality

- Validate as early as possible on the way to the journal API, ideally on the vessel system before it sends the data, so that rejections ([rule V1](/journal-api/requirements/#v1-schema-validation)) become rare.
  The crew cannot easily fix a rejected entry at sea.
- Prefer FAO ASFIS alpha-3 species codes and real [port](/reference/core/port/) codes.
  Free-form values pass schema validation, but they degrade every aggregation of the data further on.
  [Design principles](/explanation/design-principles/#species-codes) explains the species codes.
- Check that every `device-measurement` entry carries a `device_id` that resolves to a device in the equipment inventory of its journal.
  Unresolvable device references make the bulk of the data in the journal untraceable.
  [Measurements](/explanation/journal-and-entries/#measurements) explains the link.

## Related pages

- [Requirements](/journal-api/requirements/) gives the required behavior of a journal API.
- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Revisions and archiving](/explanation/revisions-and-archiving/) explains revisions and archiving.
