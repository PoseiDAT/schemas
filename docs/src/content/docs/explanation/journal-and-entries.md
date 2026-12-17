---
title: The journal and its entries
description: What a PoseiDAT journal holds, and which types of entries it contains.
sidebar:
  order: 2
---

A **[journal](/reference/core/journal/)** is the single, permanent logbook of one vessel, which brings together the data of that vessel over its lifetime.
A journal belongs to exactly one vessel, and a vessel has exactly one journal.
A journal holds this information:

- the journal identifier
- information about the [vessel](/reference/core/vessel/)
- the [equipment](/reference/core/equipment/equipment/) installed on the vessel
- the service history of the vessel (one or more records)
- events (one or more)

In the schemas, though, the [Journal](/reference/core/journal/) object is a minimal container: it holds only the journal identifier (`journal_id`) and the [Vessel](/reference/core/vessel/) details.
Everything else is recorded as [entries](/reference/core/base-entry/), and each entry names its journal in its own `journal_id` property, so the journal document does not contain the entries.
A client cannot create a journal through a journal API ([rule J1](/journal-api/requirements/#j1-administrative-provisioning)), and the vessel details of a journal come from the latest revision of its `vessel-registration` entry ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)).

A journal is append only: its history only grows.
A correction is a new revision of an entry, and a removal is archiving, as [Revisions and archiving](/explanation/revisions-and-archiving/) explains.

## The journal as a paper book

You can think of the journal much like its paper equivalent.
The cover shows the name of the vessel, and the first pages describe the vessel and list the equipment on board.
Some pages log the service work on the vessel, much like the maintenance booklet of a car.
Then the entries begin, each with a header that gives the exact date and time of the entry.
The entry itself is a collection of events at that moment in time.

## Entries

An entry is a typed, timestamped record in the journal: a departure, an arrival, a fishing activity, a sensor measurement, and so on.
Entries are never edited in place.
A correction is a new revision of the same entry, so a read gives you the latest revision while the journal keeps every revision.
[Revisions and archiving](/explanation/revisions-and-archiving/) explains how this works.

Each entry must have:

- the identifier of its journal (`journal_id`)
- a unique identifier (`entry_id`)
- its entry type (`entry_type`)
- a revision identifier (`revision`)
- the `immutable` flag, which is `false` by default
- data that is specific to the entry type

An entry can also carry its log time (`entry_datetime`), the date and time at which the entry was logged. This field is optional.

Every identifier is a UUID of version 4, and every time is in UTC in the RFC 3339 format, for example `2026-04-07T05:30:00Z`.

### The entry envelope

The [Base entry](/reference/core/base-entry/) schema defines the properties that all entries share, which together form the envelope of the entry.
Note that the client supplies every property of the envelope, `entry_id` and `revision` included.
The journal API stores the entry as the client submitted it, or it rejects the entry ([rule E1](/journal-api/requirements/#e1-submission)).

Because the client makes `entry_id` and `revision` itself, a vessel system can work without a connection.
At sea it creates entries without a server, and it submits them when a connection is available.
This also makes a resubmission harmless.
Sometimes the answer to a submission is lost and the vessel submits the same revision again, but the stored data does not change, because the journal API rejects the second copy ([rule E3](/journal-api/requirements/#e3-duplicate-revision)).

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

A journal holds at most one `equipment-inventory` entry, and the journal API must reject a second `equipment-inventory` entry with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).
The one entry is still revisable: when equipment is installed, replaced, or decommissioned, a new revision of the entry records the change, and the latest revision is the current equipment of the vessel.
Event entries can refer to equipment, for example for sensor data.
For that reason, equipment should never be removed from the inventory, but marked with a status instead, for example installed or replaced.
The guide [Create the equipment inventory](/how-to/create-the-equipment-inventory/) shows how to write, submit, and change the inventory.

### Vessel registration

A journal also holds at most one `vessel-registration` entry, and the journal API must reject a second `vessel-registration` entry with another `entry_id` ([rule E6](/journal-api/requirements/#e6-singleton-entry-types)).
When the registration details of the vessel change, for example its name, a new revision of the entry records the update.

The registration details identify the [vessel](/reference/core/vessel/): for example its name, its hull (side) number, its flag state, and its CFR number (EU Community Fleet Register).
The latest revision is the current state of the vessel, and the journal takes its vessel details from that revision ([rule J3](/journal-api/requirements/#j3-derived-vessel-identity)).

### Service history

:::note
Not implemented yet.
:::

Each time somebody does maintenance on the vessel or on its equipment, a `ServiceHistory` entry should be added to the journal.
The entry refers to the equipment and devices that were part of the work, and to who did the work.
It can also give the next maintenance interval, if there is one.

### Personal roster

:::note
Not implemented yet.
:::

The personal roster lists the people who are involved with the vessel now, in any role, from captain to passenger.
A journal should hold only one `PersonalRoster` entry, and a new revision of that entry records a change in the involvement of a person.

### Events

The flexibility of PoseiDAT lies in its event types.
Because the event schemas are structured and well defined, other systems can read and interpret the events.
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
Instead, the entries of the journal tell the story of the trip, and they share the same [trip details](/reference/core/trip-entry/), for example the trip number and the record number.

A typical trip reads like this:

1. a departure
2. zone entries and zone exits, and fishing activities, with device measurements during the whole trip
3. the end of fishing
4. an arrival

A journal API does not check the order of the entries of a trip, for example that an arrival follows a departure.
A consistent trip narrative is the concern of the data producer.
[Requirements](/journal-api/requirements/#what-is-deliberately-not-specified) lists this among the points that the rules deliberately leave out.

## Measurements

A [device measurement](/reference/entry/device-measurement/) is one reading of a sensor or another device, for example a temperature, a scale weight, or a position.
In practice, device measurements make up most of the data in a journal, because sensor streams produce orders of magnitude more entries than the events of a trip.

The `value` of a measurement is a [measurement value](/reference/core/measurement/measurement-value/): a `type` from the [measurement types](/reference/enum/measurement-type/) plus exactly one payload that matches the type.
A temperature, for example, has the type `TEMPERATURE` and a `numeric` payload.

A measurement is always immutable, because it records a physical observation, which cannot be corrected after the fact.
So the journal API must reject a `device-measurement` entry with `immutable: false` ([rule E5](/journal-api/requirements/#e5-immutability)).

The `device_id` of a measurement is a free-form string in the schema.
Under the [design principle](/explanation/design-principles/) of reference by identifier, it should hold the `device_id` of a [device](/reference/core/equipment/device/) declared in the [equipment inventory](#equipment-inventory) of the journal, so that every measurement stays traceable to the hardware that produced it.
Schema validation does not enforce this relation, so the producers and the consumers of the data should treat a `device_id` that names no device as a data-quality defect.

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

Other numeric types include `CURRENT`, `POWER`, `ENERGY_CONSUMPTION`, `HUMIDITY`, `MAGNETISM`, `FORCE`, `ACCELERATION`, and `ANGULAR_VELOCITY`.

Here is a position measurement of a GNSS receiver, taken from the [conformance samples](/journal-api/conformance-samples/):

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
- [Requirements](/journal-api/requirements/) gives the required behavior of a journal API for entries.
- [Glossary and standards](/glossary/) explains the terms in a few words.
