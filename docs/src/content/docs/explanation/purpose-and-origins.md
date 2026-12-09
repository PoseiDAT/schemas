---
title: Purpose and origins
description: Why PoseiDAT exists and which problem the vessel journal solves.
sidebar:
  order: 1
---

PoseiDAT is an open data-interchange format for fishing vessels, which systems use to exchange scientific, technical, and economic activity data that comes from the sea.
The format is a set of JSON Schemas with the MIT license, and the schemas are also available as the npm package `@poseidat/schemas`.

## The demand for data

There is a growing demand for data collection and analysis in commercial fishing.
Governments and scientists want the data for preservation, inspection, and law enforcement, while commercial companies want it for operational efficiency and to meet their legal requirements.

## The existing data sources

Many studies already exist, but each one works on a part of the available data, and the data sets have different formats and data ranges.

These studies often use the Electronic Recording and Reporting System (ERS) as a source.
The ERS records, reports, processes, stores, and sends fisheries data: catch, landing, sales, and transshipment.
It serves government control, so it records what was caught, where, and with which gear, but it captures little of the lower-level operational detail around those events.
New data sets also appear, for example sensor data, which has no place in an ERS.

European fishing vessels already report their catch events to the authorities through ERS e-logbooks.
An e-logbook is an electronic logbook, the digital replacement of the paper logbook of a fishing vessel.
PoseiDAT complements the ERS by recording the operational details around those events in one journal for each vessel: sensor readings, the state of the equipment, planned routes, and the positions of each tow.
Its field mappings stay traceable to the ERS dialects that the industry already knows, as [The standards behind PoseiDAT](/explanation/standards/#ers-dialects) explains.

At the other end, organizations such as [ICES](http://www.ices.dk) collect surveys for science and data analysis.
Each survey focuses on one subject, and it may not have enough relational markers for commercial business analysis.
A relational marker is a value that connects one record to other data.

## The vessel journal

To bring this data together, PoseiDAT introduces the _[vessel journal](/reference/core/journal/)_.
The journal is the superset of all the data from the lifetime of a vessel, and a vessel has exactly one journal.

A journal consists of _[entries](/reference/core/base-entry/)_. An entry is a time-based log record, which can contain one or more _events_.
Systems can send and collect the entries one at a time, and the entries can come from the vessel itself or from a central location on land, run by the company that operates the vessel.

The journal can then be a data source for scientific studies and for systems such as an ERS.
Each entry type has a standard schema, in the hope that more systems can exchange their data that way.
And because each entry has a type, an export can filter on that type, so the owner of the data can share with another system only the types of data that they want to share.

[The journal and its entries](/explanation/journal-and-entries/) describes the parts of a journal, and the [Journal](/reference/core/journal/) reference page lists the properties of the journal object.
