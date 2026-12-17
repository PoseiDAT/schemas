---
title: Operate a journal API
description: How to protect a journal’s history, handle uploads from vessels, and keep measurements useful at scale.
sidebar:
  order: 6
---

A [journal API](/journal-api/) has to preserve every accepted revision, even when a vessel uploads days of data at once or a server restarts. How you protect that history and what service levels you offer are operational decisions.

This advice draws on the PoseiDAT maintainers’ experience running a journal API. It adds no new requirements. See [Requirements](/journal-api/requirements/) for what every API must do and [Recommended capabilities](/journal-api/recommended-capabilities/) for guidance on queries and access control.

## Durability and audits

Permanent retention is a requirement, not a service-level choice. The API must keep all accepted revisions without rewriting them ([E2](/journal-api/requirements/#e2-append-only-correction) through [E5](/journal-api/requirements/#e5-immutability)). That includes archived entries: a delete request changes what readers see, not what the journal retains ([E7](/journal-api/requirements/#e7-archiving)).

Treat the history as an audit trail. Use durable storage and test that you can recover older revisions and archive status along with the latest data. If a legal obligation calls for physical deletion, handle it as an explicit administrative decision outside the API. Archiving doesn’t provide an exception to permanent retention.

Rejected submissions are different. Keeping a failed submission alongside its validation errors is optional ([V4](/journal-api/requirements/#v4-rejected-payload-retention)), but it can save a round trip to the vessel. If a system repeatedly sends an invalid entry, you can inspect the exact document that failed.

## Security

Use authenticated, encrypted connections and grant each client access only to the journals it needs ([A1](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants)). Prefer credentials that expire and that you can rotate. Test revocation, too: deactivating a client should end its access immediately, even if its credentials haven’t expired ([A3](/journal-api/recommended-capabilities/#a3-mechanism-is-free-revocation-is-not)).

The entry history tells you what a vessel submitted. It won’t tell you who provisioned a journal ([J1](/journal-api/requirements/#j1-administrative-provisioning)), changed a client’s permissions ([A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists)), or deactivated a client. Keep a separate log of those actions with the actor, the change, and the time.

## Times from the client

The client sets `revision` and, when present, `entry_datetime` ([E1](/journal-api/requirements/#e1-submission)). Neither tells you when the server received the entry. Vessel clocks can drift, and a vessel that’s been offline for days may upload an entire trip at once.

Ask data producers to synchronize vessel clocks, for example with the GNSS time available on board, and to submit timestamps in UTC as required. Consider recording the server’s receipt time alongside each revision. It gives you an independent record of arrival order without changing the submitted document or replacing `revision` as the basis for ordering revisions.

The no-back-dating rule ([E4](/journal-api/requirements/#e4-no-back-dating)) applies to revisions of the same `entry_id`, not to the journal as a whole. A delayed departure entry can arrive after the arrival entry for the same trip. That alone is no reason to reject either entry or the batch.

## Availability and scale

[Device measurements](/explanation/journal-and-entries/#measurements) usually account for most of the data. A trip might have one departure and one arrival, but a GPS receiver reporting once a minute can produce 1,440 positions a day. Use sensor reporting rates to estimate storage needs and test how quickly you can retrieve measurements for one device over a time range ([Q1](/journal-api/recommended-capabilities/#q1-scoped-listing)).

The journal is a system of record. If consumers need updates as soon as new entries arrive, consider a separate service that pushes those updates to them. That way, a slow subscriber doesn’t have to delay a vessel’s upload.

## Data quality

The API must validate every submission against its schema ([V1](/journal-api/requirements/#v1-schema-validation)). It’s also worth validating on board, before the vessel queues the entry for upload. The crew can address a problem while the details are fresh instead of waiting for a rejection days later.

A valid document can still be hard to use. Two checks are especially useful:

- **Use consistent codes.** Prefer FAO ASFIS alpha-3 species codes, such as `PLE` for European plaice, and recognized [port](/reference/core/port/) codes. Free-form values can pass validation, but a report that groups catches by code may count `PLE` and `plaice` separately. [Design principles](/explanation/design-principles/#species-codes) explains the choice of species codes.
- **Check device references.** Match the `device_id` of each `device-measurement` to a device in that journal’s equipment inventory. Without a match, readers can’t trace the measurement back to the hardware that produced it. See [Measurements](/explanation/journal-and-entries/#measurements).

## Related pages

- [Requirements](/journal-api/requirements/) defines what a conforming journal API must do.
- [Recommended capabilities](/journal-api/recommended-capabilities/) covers queries and access control for external clients.
- [Revisions and archiving](/explanation/revisions-and-archiving/) explains how the journal preserves its history.
