---
title: Purpose and origins
description: Why PoseiDAT exists and which problem the vessel journal solves.
sidebar:
  order: 1
---

PoseiDAT is an open data format for fishing vessels. Systems use it to exchange scientific, technical, and economic activity data that comes from the sea.
The format is a set of JSON Schemas with the MIT license. The schemas are also available as the npm package `@poseidat/schemas`.

## The demand for data

Commercial fishing needs more and more data collection and analysis.
Governments and scientists want the data for preservation, inspection, and law enforcement.
Commercial companies want the data for operational efficiency and to meet their legal requirements.

## The existing data sources

Many studies already exist. Each study works on a part of the available data. The data sets have different formats and data ranges.

These studies often use the Electronic Recording and Reporting System (ERS) as a source.
The ERS records, reports, processes, stores, and sends fisheries data: catch, landing, sales, and transshipment.
The ERS focuses on government use. It records what was caught, where, and with which gear.
It does not hold the lower-level operational details.
New data sets also appear, for example sensor data. Sensor data has no place in an ERS.

European fishing vessels already report their catch events to the authorities through ERS e-logbooks.
An e-logbook is an electronic logbook. It replaces the paper logbook of a fishing vessel.
PoseiDAT complements the ERS. It records the operational details around the events of the ERS, in one journal for each vessel.
Examples are sensor readings, the state of the equipment, planned routes, and the positions of each tow.
The field mappings of PoseiDAT stay traceable to the ERS dialects that the industry already knows.
[The standards behind PoseiDAT](/explanation/standards/#ers-dialects) explains these mappings.

At the other end, organizations such as [ICES](http://www.ices.dk) collect surveys for science and data analysis.
Each survey focuses on one subject.
Sometimes a survey does not have enough relational markers for commercial business analysis.
A relational marker is a value that connects one record to other data.

## The vessel journal

PoseiDAT introduces the _[vessel journal](/reference/core/journal/)_.
The journal is the superset of all the data from the lifetime of a vessel.
A vessel has exactly one journal.

A journal consists of _[entries](/reference/core/base-entry/)_. An entry is a time-based log record. It can contain one or more _events_.
Systems can send and collect the entries one at a time.
Entries can come from the vessel itself. They can also come from a central location on land, run by the company that operates the vessel.

The journal can then be a data source for scientific studies and for systems such as an ERS.
Each entry type has a standard schema. The aim is that more systems can exchange their data that way.
Each entry has a type, so an export can filter on that type.
The owner of the data can then share only the types of data that they want to share with another system.

[The journal and its entries](/explanation/journal-and-entries/) describes the parts of a journal.
The [Journal](/reference/core/journal/) reference page lists the properties of the journal object.
