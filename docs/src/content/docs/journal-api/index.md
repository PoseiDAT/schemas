---
title: Journal API
description: What a journal API is, an order in which to read these pages, and where each chapter of the earlier package is.
sidebar:
  label: Overview
---

A **journal API** is a service that stores and serves PoseiDAT journals.
These pages are for teams that build their own journal API, without access to the source code of another journal API and without any assumption about their technology stack.
The PoseiDAT schemas are the data contract; these pages specify the behavior around them.
They deliberately do not prescribe a transport, a framework, a storage technology, or an authentication technology.

The rules are the measure: a journal API that follows the rules on the [Requirements](/journal-api/requirements/) page conforms.

## Device measurements

In practice, device measurements make up most of the data in a journal, because sensor streams produce orders of magnitude more entries than trip events.
A [device measurement](/reference/entry/device-measurement/) records a physical observation of one device, for example a temperature or a position, and it is always immutable ([rule E5](/journal-api/requirements/#e5-immutability)).
[Measurements](/explanation/journal-and-entries/#measurements) explains the basics of a measurement.
The lesson [Record a measurement](/tutorials/record-a-measurement/) writes and validates two measurements, and the guide [Log a GPS position](/how-to/log-a-gps-position/) writes one position and submits it to a journal API.

## Reading order

A team that builds a journal API can read the pages in this order:

1. The data model: [The journal and its entries](/explanation/journal-and-entries/), [Revisions and archiving](/explanation/revisions-and-archiving/), and the [Reference](/reference/) of each schema.
2. [Requirements](/journal-api/requirements/): the required behavior, in rules for journals, the entry lifecycle, and validation.
3. [Recommended capabilities](/journal-api/recommended-capabilities/): the query and access-control capabilities that are recommended for a journal API with external consumers.
4. [Conformance samples](/journal-api/conformance-samples/): synthetic journals and entries with their expected outcomes.
5. [Recommended HTTP interface](/journal-api/http-interface/): the recommended routes and status codes for a journal API over HTTP.

## Rule strengths

Each rule has an identifier and a fixed title, for example "E3. Duplicate revision".
The rules use two strengths: **must** rules are required for conformance, and **should** rules are strong recommendations.
The should rules are not required for conformance.

## Existing software

The PoseiDAT maintainers operate a journal API. Its source is not public, so these pages use the rules as the measure and not that service.
The **on-board uploader** is the client software that vessels use with that service.
It buffers entries on board, because the connection at sea is intermittent, and submits them when a connection is available.

## Where the chapters of the earlier package are

Before this site, teams got an information package with eight chapters.
The table shows where each part of the package is now.

| Part of the package | Where it is now |
| --- | --- |
| README | This page and [Conformance samples](/journal-api/conformance-samples/) |
| 1. Domain primer: what PoseiDAT is, and the core concepts | This page, [Purpose and origins](/explanation/purpose-and-origins/), and [The journal and its entries](/explanation/journal-and-entries/) |
| 1. Domain primer: the standards | [The standards behind PoseiDAT](/explanation/standards/) |
| 2. Data model | [The journal and its entries](/explanation/journal-and-entries/), [Revisions and archiving](/explanation/revisions-and-archiving/), [Design principles](/explanation/design-principles/), and the [Reference](/reference/) |
| 3. Journal API requirements | [Requirements](/journal-api/requirements/) |
| 4. Recommended capabilities | [Recommended capabilities](/journal-api/recommended-capabilities/) |
| 5. Conformance samples | [Conformance samples](/journal-api/conformance-samples/) |
| 6. Recommendations | [Operate a journal API](/explanation/operate-a-journal-api/) |
| 7. Glossary | [Glossary and standards](/glossary/) |
| 8. Wire compatibility | [Recommended HTTP interface](/journal-api/http-interface/) |
