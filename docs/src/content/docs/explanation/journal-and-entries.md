---
title: The journal and its entries
description: What a PoseiDAT journal holds, and which types of entries it contains.
sidebar:
  order: 2
---

A _[journal](/reference/core/journal/)_ is the record of one vessel. It brings together the data of the vessel over its lifetime.
A journal belongs to exactly one vessel, and a vessel has exactly one journal.
A journal holds this information:

- the journal identifier
- information about the [vessel](/reference/core/vessel/)
- the [equipment](/reference/core/equipment/equipment/) installed on the vessel
- the service history of the vessel (one or more records)
- events (one or more)

In the schemas, the [Journal](/reference/core/journal/) object holds only the journal identifier (`journal_id`) and the [Vessel](/reference/core/vessel/) details.
A client cannot create a journal through a journal API ([rule J1](/journal-api/requirements/#j1-administrative-provisioning)).
A journal API takes the vessel details of a journal from the latest revision of its `vessel-registration` entry ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)).
The other information is in [entries](/reference/core/base-entry/).
Each entry names its journal in its own `journal_id` property.
The journal document does not contain the entries.

A journal is append only: its history only grows.
A correction is a new revision of an entry, and a removal is archiving.
[Revisions and archiving](/explanation/revisions-and-archiving/) explains both.

## The journal as a paper book

Think of the journal as its paper equivalent.
The cover shows the name of the vessel.
The first pages describe the vessel and list the equipment on board.
Some pages log the service work on the vessel, like the maintenance booklet of a car.
Then the entries begin.
Each entry starts with a header that gives the exact date and time of the entry.
The entry itself is a collection of events at that moment in time.

## Entries

An entry is a time-based log record in the journal.
Each entry has one entry type, for example a departure, an arrival, a fishing activity, or a sensor measurement.
Nobody changes an entry in place.
A correction is a new revision of the entry. A read of the entry gives the newest revision, and the journal keeps every revision.
[Revisions and archiving](/explanation/revisions-and-archiving/) explains how.

Each entry must have:

- the identifier of its journal (`journal_id`)
- a unique identifier (`entry_id`)
- its entry type (`entry_type`)
- a revision identifier (`revision`)
- the `immutable` flag, which is `false` by default
- data that is specific to the entry type

We recommend that each entry also has its log time (`entry_datetime`): the date and time of the log record.

Each identifier is a UUID of version 4.
Each time is in UTC in the RFC 3339 format, for example `2026-04-07T05:30:00Z`.

### The entry envelope

The [Base entry](/reference/core/base-entry/) schema defines the properties that all entries share.
Together, these properties are the envelope of the entry.
The client supplies every property of the envelope, also `entry_id` and `revision`.
The journal API stores the entry as the client submitted it, or it rejects the entry ([rule E1](/journal-api/requirements/#e1-submission)).

The client makes `entry_id` and `revision` itself, so that a vessel system works without a connection.
At sea, the vessel system creates entries and needs no server for that.
When a connection is available, it submits them.
Sometimes the answer to a submission is lost, and the vessel submits the same revision again.
The stored data then does not change, because the journal API rejects the second copy ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).

## Entry types

PoseiDAT has these entry types:

| Entry type | Number in one journal | Reference page or status |
| --- | --- | --- |
| Equipment inventory | At most 1 | [Equipment inventory](/reference/entry/equipment-inventory/) |
| Vessel registration | At most 1 | [Vessel registration](/reference/entry/vessel-registration/) |
| Service history | 1 or more | Not implemented yet |
| Personal roster | 1 | Not implemented yet |
| Events | 1 or more | See [Events](#events) |

### Equipment inventory

A journal holds at most one `equipment-inventory` entry.
The journal API must reject a second `equipment-inventory` entry with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).
When equipment is installed, replaced, or decommissioned, a new revision of the entry gives the update.
The latest revision is the current equipment of the vessel.
Event entries can refer to equipment, for example for sensor data.
For that reason, we recommend that you never remove equipment from the inventory.
Mark it with a status instead, for example installed or replaced.

### Vessel registration

A journal holds at most one `vessel-registration` entry.
The journal API must reject a second `vessel-registration` entry with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).
When the registration details of the vessel change, for example its name, a new revision of the entry gives the update.

The registration details identify the [vessel](/reference/core/vessel/).
Examples are its name, its hull (side) number, its flag state, and its CFR number (EU Community Fleet Register).
The latest revision is the current state of the vessel.
The journal takes its vessel details from that revision ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)).

### Service history

:::note
Not implemented yet.
:::

Each time somebody does maintenance on the vessel or on its equipment, we recommend that you add a `ServiceHistory` entry to the journal.
The entry refers to the equipment and devices that were part of the work, and to who did the work.
If there is a next maintenance interval, the entry can also give it.

### Personal roster

:::note
Not implemented yet.
:::

The personal roster lists the people who are involved with the vessel now, in any role.
A role can be anything from captain to passenger.
We recommend only one `PersonalRoster` entry in a journal.
When the involvement of a person changes, a new revision of the entry gives the update.

### Events

The event types give PoseiDAT its flexibility.
The event schemas are structured and well defined, so other systems can read and interpret the events.
The list of event types will grow as the project continues.
Here are examples of events that a journal entry can contain:

- [DeviceMeasurement](/reference/entry/device-measurement/)
- DeviceNotification (warning, error, failure)
- Navigational
- [Departure](/reference/entry/departure/)
- [Arrival](/reference/entry/arrival/)
- Landing
- ZoneCrossing
- TowStart
- TowEnd
- FishingHaul
- ProductionBatch

## Trips

A trip is one voyage from the departure from a port to the arrival in a port.
A journal does not store a trip as an object.
The entries of the journal tell the story of the trip.
They share the same [trip details](/reference/core/trip-entry/), for example the trip number and the record number.

A typical trip has these entries:

1. a departure
2. zone entries and zone exits, and fishing activities, with device measurements during the whole trip
3. the end of fishing
4. an arrival

A journal API does not check the order of the entries of a trip.
The producer of the data is responsible for a consistent story of the trip.
[Requirements](/journal-api/requirements/#what-is-deliberately-not-specified) lists this among the points that the rules leave out.

## Measurements

A [device measurement](/reference/entry/device-measurement/) records a physical observation of one device, for example a temperature or a position.
In practice, device measurements are the largest part of the data in a journal.
Three basics apply to each measurement:

- The `value` is a [measurement value](/reference/core/measurement/measurement-value/).
  It has a `type` from the [measurement types](/reference/enum/measurement-type/) and exactly one payload that matches the type.
- A measurement is always immutable, because nobody corrects a physical observation afterwards.
  The journal API must reject a `device-measurement` entry with `immutable: false` ([rule E5](/journal-api/requirements/#e5-immutability)).
- By convention, the `device_id` names a device of the [equipment inventory](#equipment-inventory) of the journal.
  Then each measurement stays traceable to the hardware that made it.

We recommend that each producer of data follows this convention: the `device_id` of a measurement holds the `device_id` of a [device](/reference/core/equipment/device/) in the `equipment-inventory` entry.
This convention follows the principle to refer to an entity by its identifier.
Schema validation does not enforce this relation.
We recommend that the producers and the consumers of the data treat a `device_id` that names no device as a defect of data quality.

A measurement value has one of these payloads:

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

Other numeric types are, for example, `CURRENT`, `POWER`, `ENERGY_CONSUMPTION`, `HUMIDITY`, `MAGNETISM`, `FORCE`, `ACCELERATION`, and `ANGULAR_VELOCITY`.

This entry is a position measurement of a GNSS receiver.
It is a sample of the [conformance samples](/journal-api/conformance-samples/):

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

[Log a GPS position](/how-to/log-a-gps-position/) shows how to write such an entry and submit it to a journal API.

## Entry schemas in the package

The npm package has a schema for each of these ten entry types:

- [Arrival](/reference/entry/arrival/)
- [Departure](/reference/entry/departure/)
- [Device measurement](/reference/entry/device-measurement/)
- [End of fishing activity](/reference/entry/end-of-fishing/)
- [Equipment inventory](/reference/entry/equipment-inventory/)
- [Fishing activity](/reference/entry/fishing-activity/)
- [Route](/reference/entry/route/)
- [Vessel registration](/reference/entry/vessel-registration/)
- [ZoneEnter](/reference/entry/zone-enter/)
- [ZoneExit](/reference/entry/zone-exit/)

## Related pages

- [Tutorials](/tutorials/) are lessons that build a journal and a receiver step by step.
- [Requirements](/journal-api/requirements/) gives the rules that a journal API must follow for entries.
- [Glossary and standards](/glossary/) explains the terms in a few words.
