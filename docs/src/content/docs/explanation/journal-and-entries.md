---
title: The journal and its entries
description: What a PoseiDAT journal holds, and which types of entries it contains.
sidebar:
  order: 2
---

A _[journal](/reference/core/journal/)_ is the record of one vessel. It brings together the data of the vessel over its lifetime, or over one ownership period.
A journal holds this information:

- the journal identifier
- information about the [vessel](/reference/core/vessel/)
- the [equipment](/reference/core/equipment/equipment/) installed on the vessel
- the service history of the vessel (one or more records)
- events (one or more)

In the schemas, the [Journal](/reference/core/journal/) object holds only the journal identifier (`journal_id`) and the [Vessel](/reference/core/vessel/) details.
The other information is in [entries](/reference/core/base-entry/).
Each entry names its journal in its own `journal_id` property.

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
We recommend that each entry has at least:

- a unique identifier
- a revision identifier
- a date and time in UTC
- data that is specific to the entry type

The [Base entry](/reference/core/base-entry/) schema defines the properties that all entries share.
A newer revision of an entry replaces the older one. [Revisions and archiving](/explanation/revisions-and-archiving/) explains how.

## Entry types

PoseiDAT has these entry types:

| Entry type | Number in one journal | Reference page or status |
| --- | --- | --- |
| Equipment inventory | 1 | [Equipment inventory](/reference/entry/equipment-inventory/) |
| Vessel registration | 1 | [Vessel registration](/reference/entry/vessel-registration/) |
| Service history | 1 or more | Not implemented yet |
| Personal roster | 1 | Not implemented yet |
| Events | 1 or more | See [Events](#events) |

### Equipment inventory

We recommend only one `EquipmentInventory` entry in a journal.
When equipment is installed, replaced, or decommissioned, a new revision of the entry gives the update.
Event entries can refer to equipment, for example for sensor data.
For that reason, we recommend that you never remove equipment from the inventory.
Mark it with a status instead, for example installed or replaced.

### Vessel registration

We recommend only one `VesselRegistration` entry in a journal.
When the registration details of the vessel change, a new revision of the entry gives the update.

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
