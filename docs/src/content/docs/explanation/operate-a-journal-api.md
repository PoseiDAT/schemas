---
title: Operate a journal API
description: Advice for the operation of a journal API, for durability, security, client times, scale, and data quality.
sidebar:
  order: 6
---

This page gives advice for the operation of a [journal API](/journal-api/).
The advice comes from the operation of the journal API that the PoseiDAT maintainers operate.
It is not a requirement. A journal API conforms without it.
Each journal API sets its own service levels.

Each recommendation links to the rules that it supports.
The rules are on the [Requirements](/journal-api/requirements/) page and the [Recommended capabilities](/journal-api/recommended-capabilities/) page.

## Durability and audits

- We recommend that you treat the revision history as an audit trail.
  Store each revision durably and never write over it.
  If the storage does not keep each revision, the append-only rules [E2](/journal-api/requirements/#e2-append-only-correction) to [E5](/journal-api/requirements/#e5-immutability) lose their value.
- We recommend that you keep archived entries without a time limit.
  Archiving ([rule E7](/journal-api/requirements/#e7-archiving)) exists so that "deleted" data stays available for audits and disputes.
  We recommend that a physical deletion is only an explicit administrative decision, for example a decision about the legal retention period.
  We recommend that a physical deletion is never a side effect of an API request.
- We recommend that you consider keeping each rejected submission together with its validation errors ([rule V4](/journal-api/requirements/#v4-rejected-payload-retention)).
  If a vessel system sends bad data, this is in practice the fastest way to find the cause.
  Without it, the invalid payload is lost at the moment of the rejection.

## Security

- We recommend that you serve the journal API only over a transport that is authenticated and encrypted.
  [Rule A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants) asks for authenticated clients.
- We recommend that you use credentials that expire and that you can rotate.
  Whatever the mechanism, we recommend that you practice the deactivation of a client ([rule A3](/journal-api/recommended-capabilities/#a3-mechanism-is-free-revocation-is-not)).
  We recommend that a deactivation takes effect immediately, and not at the next renewal of the credential.
- We recommend that you log each administrative action with who did what and when.
  Examples are the provisioning of a journal ([rule J1](/journal-api/requirements/#j1-administrative-provisioning)), a change of a grant ([rule A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists)), and the deactivation of a client.
  These actions are outside the audit trail of the journal API itself.

## Times from the client

The client sets both `revision` and `entry_datetime` ([rule E1](/journal-api/requirements/#e1-submission)).
The clocks of vessels drift.

- We recommend that you consider storing a receipt time of the server with each stored revision.
  With that time, you can settle a dispute about the order of revisions without the clock of the client.
- We recommend that you ask the producers of data to synchronize the clocks of their vessel systems.
  GNSS time is available on board.
  We also recommend that you ask them to always submit times in UTC, as the schemas require.
- We recommend that you expect entries that arrive out of order.
  A vessel without a connection can upload the entries of several days in one batch.
  The rule [E4](/journal-api/requirements/#e4-no-back-dating) applies to each entry separately, and not to the journal as a whole.
  We recommend that you do not reject a batch only because the activity dates of its entries are mixed.

## Availability and scale

- In practice, [device measurements](/explanation/journal-and-entries/#measurements) are most of the data.
  Sensors make orders of magnitude more entries than the events of a trip.
  We recommend that you size the storage and the query paths for that.
  The filters on device and on time in [rule Q1](/journal-api/recommended-capabilities/#q1-scoped-listing) exist for this reason.
- The journal API is a system of record. It is not a real-time channel.
  If consumers need a delivery that pushes data to them, we recommend that you build it next to the journal API and not into it.

## Data quality

- We recommend that the data is validated as early as possible on its way to the journal API.
  Ideally, the vessel system validates the data before it sends the data.
  The crew cannot easily fix a rejected entry at sea, so rejections ([rule V1](/journal-api/requirements/#v1-schema-validation)) then become rare.
- We recommend that you use the FAO ASFIS alpha-3 species codes and real [port](/reference/core/port/) codes.
  Free values pass the schema validation, but they make every aggregation of the data worse.
  [Design principles](/explanation/design-principles/#species-codes) explains the species codes.
- We recommend that you find each `device-measurement` entry with a `device_id` that names no device of the equipment inventory of its journal.
  Without that link, most of the data of the journal cannot be traced to its hardware.
  [Measurements](/explanation/journal-and-entries/#measurements) explains the link.

## Related pages

- [Requirements](/journal-api/requirements/) gives the rules that every journal API must follow.
- [Recommended capabilities](/journal-api/recommended-capabilities/) gives the rules for queries and access control.
- [Revisions and archiving](/explanation/revisions-and-archiving/) explains revisions and archiving.
