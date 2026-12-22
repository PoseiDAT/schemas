---
title: The journal and its entries
description: How a vessel’s journal connects equipment, sensor readings, and the events of a fishing trip.
sidebar:
  order: 2
---

Each vessel has one journal for its entire working life. A new trip, a change of name, or a replacement engine all belong in the same journal.

If you open a [Journal](/reference/core/journal/) document, you’ll find just two fields: `journal_id` and `vessel`. Where are the trips and sensor readings?
They’re separate [entries](/reference/core/base-entry/). Each one carries the same `journal_id`, so a vessel can send a single reading without sending its entire history.

## The journal as a paper book

Think of the journal document as the cover of a logbook. It identifies the [vessel](/reference/core/vessel/). Inside, the crew records departures, fishing activities, and arrivals. Instruments on board contribute their own entries throughout the voyage.

If the crew spots a mistake in yesterday’s catch weight, they add a correction on a new page. They don’t erase the original figure. That’s what **append-only** means in PoseiDAT.

## Entries

An entry is a record with a type and one or more versions, called **revisions**. The original catch report and its correction are two revisions of the same entry.
When you request that entry, the journal API returns the latest revision. You can still retrieve the original from the revision history.

[Revisions and archiving](/explanation/revisions-and-archiving/) explains how to correct an entry or take it out of the default results without losing its history.

### The entry envelope

Every entry has five required fields in addition to the data specific to its type. These shared fields form the **envelope** defined by the [Base entry](/reference/core/base-entry/) schema:

- `journal_id` identifies the vessel’s journal.
- `entry_id` identifies the entry and stays the same across revisions.
- `entry_type` determines which schema applies to the document.
- `revision` is the timestamp of this version of the entry.
- `immutable` determines whether the API can accept another revision. Set it to `false` for an entry you plan to correct. You must supply it even though the schema lists `false` as the default.

The optional `entry_datetime` records when the system logged the entry. That can differ from the time of a correction or the event itself. Use UUIDs of version 4 for journal and entry IDs, and RFC 3339 timestamps in UTC, such as `2026-04-07T05:30:00Z`.

The client supplies the entire document, including `entry_id` and `revision`. The API either stores it as submitted or rejects it ([rule E1](/journal-api/requirements/#e1-submission)).
This lets a vessel record entries offline and upload them when it reconnects. If the API stores an entry but the response gets lost, the client can resend the same document. The API recognizes the duplicate by its `entry_id` and `revision` and rejects it without storing a second copy ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).

## Entry types

Two entry types describe the vessel itself: its equipment inventory and its registration. A journal can have at most one entry of each type, but each can have many revisions ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).

Other entries describe [events](#events), measurements, or planned routes. See [Entry schemas in the package](#entry-schemas-in-the-package) for the full list of supported types.

### Equipment inventory

The `equipment-inventory` entry lists the vessel’s [equipment](/reference/core/equipment/equipment/) and the devices that make up each system. For example, the navigation system might include a satellite receiver and a chart display. A position measurement identifies the receiver, not the whole system.

When you replace the receiver, submit a new revision of the inventory with the same `entry_id`. Give the new receiver its own `device_id` and keep the old device in the inventory so you can trace earlier readings back to it.
Neither the equipment nor the device schema has a status field. If you need to distinguish active devices from retired ones, track that separately.

See [Create the equipment inventory](/how-to/create-the-equipment-inventory/) for a worked example.

### Vessel registration

An administrator creates the journal outside the client-facing API ([rule J1](/journal-api/requirements/#j1-administrative-provisioning)). Until the first `vessel-registration` entry arrives, the API reports the vessel details as unavailable.

From then on, the API takes the vessel’s name, hull number, flag state, and other details from the latest registration revision ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)). These can include the vessel’s EU Community Fleet Register (CFR) number.
If the vessel changes its name, submit a new revision of the registration. The journal ID stays the same.

### Service history

The package doesn’t yet define a service history entry. The idea is to record each maintenance job, who did the work, which equipment and devices were involved, and when the next service is due.

### Personal roster

The package doesn’t yet define a roster entry either. A roster would list everyone involved with the vessel, from captain to passenger. Each change would be a new revision of the same roster.

### Events

An event can mark a moment, such as a departure, or cover a period of time. For example, a single fishing activity entry describes a tow from the moment the crew deploys the gear until they retrieve it. The entry also records the fishing zone, gear, and catch.

## Trips

A trip begins when the vessel leaves port and ends when it arrives in port. There’s no separate document for the trip as a whole. Instead, each trip entry includes a [trip object](/reference/core/trip-entry/) with a shared `trip_nr` and its own `record_nr`.

In [Record a fishing trip](/tutorials/record-a-fishing-trip/), `SeaDragon` makes trip `2021-011`. The four records are:

1. Departure from Urk.
2. A tow with a beam trawl.
3. The end of fishing for the trip.
4. Arrival back in Urk to land the catch.

A longer account might include more tows, zone entries, and zone exits. You can also use timestamps to match sensor readings to a tow. A device measurement doesn’t carry a trip number.

The journal API validates individual entries. It doesn’t check that an arrival follows a departure or that all the events of a trip are present. The [data producer is responsible for that consistency](/journal-api/requirements/#what-is-deliberately-not-specified).

## Measurements

A [device measurement](/reference/entry/device-measurement/) records one observation, such as a position, a temperature, or a weight. A receiver can report thousands of positions during a single tow, so measurements often account for most of the entries in a journal.

Unlike a catch report, a measurement records what the instrument reported at that moment. That’s why it’s immutable: a journal API never stores it as an entry you can revise ([rule E5](/journal-api/requirements/#e5-immutability)).

A `SCALE` measurement is the exception. You can revise it for as long as `immutable` is `false`, because details about the catch often become known after the weighing. There are two ways to say which haul the product came from, and you can combine them:

- **In the measurement itself.** Set `haul_number`, `haul_date_start`, and `haul_date_end`. This works without any other entry.
- **Through a related entry.** Set `tow_entry_id` to the `entry_id` of the [fishing activity](/reference/entry/fishing-activity/) that holds the tow. If the two disagree, the fishing activity takes precedence.

If the fishing activity doesn’t exist yet at the time of weighing, submit the measurement with the haul fields. Add `tow_entry_id` in a later revision.

To trace a reading back to its source, look up its `device_id` in the journal’s [equipment inventory](#equipment-inventory). The schema accepts any string here. If you can’t find the [device](/reference/core/equipment/device/), flag the reading for review. [Design principles](/explanation/design-principles/) explains why these links matter.

The [measurement value](/reference/core/measurement/measurement-value/) combines a [type code](/reference/enum/measurement-type/) with exactly one payload. The schema checks the code and the number of payloads, but your application needs to match the two. For example, a `POSITION` with a `numeric` payload can pass validation even though it has no coordinates.

Use these pairings when you write a measurement:

| Payload | Measurement type |
| --- | --- |
| [`numeric`](/reference/core/measurement/numeric/) | A numeric type, for example `TEMPERATURE`, `PRESSURE`, `RPM`, `SPEED`, `DEPTH`, `VOLTAGE`, or `ONOFF` |
| [`position`](/reference/core/measurement/position/) | `POSITION` |
| [`scale`](/reference/core/measurement/scale/) | `SCALE` |
| [`trawl_tension`](/reference/core/measurement/trawl-tension/) | `TRAWL_TENSION` |
| [`fuel_consumption`](/reference/core/measurement/fuel-consumption/) | `FUEL_CONSUMPTION` |
| [`spatial_axes`](/reference/core/measurement/spatial-axes/) | `SPATIAL_AXES` |
| [`subsurface`](/reference/core/measurement/subsurface/) | `SUBSURFACE` |
| [`speedlog`](/reference/core/measurement/speedlog/) | `SPEEDLOG` |
| [`weather`](/reference/core/measurement/weather/) | `WEATHER` |

Other numeric types include `CURRENT`, `POWER`, `ENERGY_CONSUMPTION`, `HUMIDITY`, `MAGNETISM`, `FORCE`, `ACCELERATION`, and `ANGULAR_VELOCITY`.

In this [conformance sample](/journal-api/conformance-samples/), a satellite navigation (GNSS) receiver reports a position. Notice how `device_id` identifies the receiver and `value.position` contains the coordinates and details of the fix:

```json
{
  "journal_id": "b7e2d1f0-3c4a-4b5d-8e6f-7a8b9c0d1e2f",
  "entry_id": "e1000000-0000-4000-8000-000000000006",
  "entry_type": "device-measurement",
  "entry_datetime": "2026-04-07T08:00:00Z",
  "revision": "2026-04-07T08:00:00Z",
  "immutable": true,
  "device_id": "d0000000-0000-4000-8000-000000000002",
  "value": {
    "type": "POSITION",
    "position": {
      "latitude": 53.26,
      "longitude": 4.78,
      "course_made_good": 285,
      "speed_over_ground": 2.6,
      "fix_quality": "GPS_FIX",
      "fix_type": "3D_FIX",
      "number_of_satellites": 11
    }
  }
}
```

To submit a reading like this one, follow [Log a GPS position](/how-to/log-a-gps-position/).

## Entry schemas in the package

The npm package supports ten values for `entry_type`. Follow a link to see the fields for that type:

- [`arrival`](/reference/entry/arrival/)
- [`departure`](/reference/entry/departure/)
- [`device-measurement`](/reference/entry/device-measurement/)
- [`end-of-fishing`](/reference/entry/end-of-fishing/)
- [`equipment-inventory`](/reference/entry/equipment-inventory/)
- [`fishing-activity`](/reference/entry/fishing-activity/)
- [`route`](/reference/entry/route/)
- [`vessel-registration`](/reference/entry/vessel-registration/)
- [`zone-enter`](/reference/entry/zone-enter/)
- [`zone-exit`](/reference/entry/zone-exit/)

## Related pages

- [Tutorials](/tutorials/): Create a journal and build a receiver for its entries.
- [Requirements](/journal-api/requirements/): Find the rules for accepting, revising, and archiving entries.
- [Glossary and standards](/glossary/): Look up a term or a standard.
