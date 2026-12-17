---
title: Purpose and origins
description: How a vessel journal connects catch records with what happened on board.
sidebar:
  order: 1
---

A catch record tells you a vessel caught 300 kg of plaice. How long did the tow take, and how much fuel did it use?
With a PoseiDAT vessel journal, you can use the tow’s start and end times to find the fuel readings for that stretch of the trip.

PoseiDAT is an open format for exchanging scientific, technical, and economic data about fishing vessel operations.
The npm package [`@poseidat/schemas`](https://www.npmjs.com/package/@poseidat/schemas) contains the MIT-licensed JSON Schemas that define the format.

## The demand for data

Different people need different details about the same trip.
Scientists study the impact of fishing on fish stocks. Authorities use catch data for conservation, inspections, and enforcement.
Vessel operators need to meet reporting requirements, but they also want to know how efficiently they’re fishing.

## The existing data sources

Much of the data already exists, but it’s spread across systems that use different formats and cover different periods.

In Europe, many fishing vessels use electronic logbooks (e-logbooks) to report catches to authorities through the Electronic Recording and Reporting System (ERS).
ERS also covers landings, sales, and transshipments.
A catch report may tell you what the crew caught, where they caught it, and which gear they used. It typically won’t include a stream of sensor readings from the tow.

Scientific surveys, such as those coordinated by [ICES](https://www.ices.dk/), often focus on a particular research question.
The results may lack the identifiers you’d need to match an observation to a specific vessel or trip.

## The vessel journal

Each vessel has one [journal](/reference/core/journal/) for its entire working life.
It brings together catch records, planned routes, positions along each tow, equipment inventories, and sensor readings.

Systems on board and ashore can send [entries](/reference/core/base-entry/) one at a time.
Each entry type has its own schema, whether it describes a tow, a temperature reading, or the vessel itself.
The data owner can filter an export by type to share just the records a study needs, such as fishing activities and device measurements.

The journal can also supply data for ERS reports. Some property descriptions include [ERS field mappings](/explanation/standards/#ers-dialects) to help you match journal data to reporting fields.

See [The journal and its entries](/explanation/journal-and-entries/) for how entries fit together and the [Journal reference](/reference/core/journal/) for the properties of the journal object itself.
