---
title: Glossary and standards
description: The terms that the PoseiDAT pages use, and the standards that PoseiDAT data follows.
---

This page explains the terms of PoseiDAT and the journal API in a few words.
Each term links to the page that explains it in full.
The second table lists the standards that PoseiDAT data follows.

## Terms

| Term | Meaning |
| --- | --- |
| [Archiving](/explanation/revisions-and-archiving/#archiving-entries) | Marking all revisions of an entry as withdrawn. Nothing is deleted. Archiving is the only form of deletion in a journal API. |
| [Catch on board](/reference/entry/departure/) | The fish on the vessel at the moment of an event. Departure, zone, and arrival entries declare it. |
| [CFR](/reference/core/vessel/) | The Community Fleet Register number. It identifies a vessel in the whole EU. It has a country code of 3 letters and 9 more characters. |
| [Client](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants) | An authenticated system that sends or reads journal data. Examples are a vessel system, an aggregator, and a research platform. |
| [Discard](/reference/enum/reason-discard/) | Caught fish that go back into the sea. A discard has a coded reason. |
| [E-logbook](/explanation/purpose-and-origins/) | An electronic logbook. It replaces the paper logbook of a fishing vessel. |
| [Entry](/explanation/journal-and-entries/#entries) | One record in a journal. An entry has a type and one or more revisions. |
| [ERS](/explanation/purpose-and-origins/#the-existing-data-sources) | The Electronic Recording and Reporting System, also called the Electronic Reporting System. It is the EU system for the electronic report of fishing activity to the authorities. |
| [Grant](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) | The access record of one client for one journal. It lists the entry types that the client can read and the entry types that it can write. |
| [Haul or tow](/reference/entry/fishing-activity/) | One cycle of fishing gear, from the deployment to the retrieval. A `fishing-activity` entry records it. |
| [Immutable entry](/journal-api/requirements/#e5-immutability) | An entry that accepts no further revisions. |
| [Journal](/explanation/journal-and-entries/) | The single logbook of one vessel. It only grows. |
| [Landing](/reference/enum/reason-arrival/) | Bringing caught fish ashore. It is the usual reason for an arrival (`LAN`). |
| [Revision](/explanation/revisions-and-archiving/#revisions) | One version of an entry. Its identifier is a time in UTC in the RFC 3339 format, which the client sets. |
| [Singleton entry](/journal-api/requirements/#e6-singleton-entry-types) | An entry of a type that a journal holds at most one time: `vessel-registration` and `equipment-inventory`. |
| [Transshipment](/reference/enum/reason-arrival/) | Moving catch from one vessel to another vessel (`TRA`). |
| [Trip](/explanation/journal-and-entries/#trips) | One voyage from a departure to an arrival. Entries with the same trip details tell the trip. |

## Standards

PoseiDAT data uses existing standards and does not invent its own codes.
[The standards behind PoseiDAT](/explanation/standards/) explains how the data uses them.

| Standard | Used for | Source |
| --- | --- | --- |
| JSON Schema draft-07 | The schema language of all PoseiDAT schemas | [json-schema.org](https://json-schema.org/specification-links#draft-7) |
| RFC 3339 | All times, always in UTC | [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) |
| UUID version 4 | All identifiers | [RFC 4122](https://www.rfc-editor.org/rfc/rfc4122) |
| FAO ISSCFG | The codes of the [fishing gear types](/reference/enum/fishing-gear-type/) | The FAO classification of fishing gear, in the FAO CWP handbook |
| FAO Major Fishing Areas | The zone fields from `fao_area` to `fao_unit` of a [fishing zone](/reference/core/fishing-zone/) | [FAO area codes](https://www.fao.org/fishery/en/area/search) |
| FAO ASFIS | The recommended species codes (alpha-3) | [ASFIS list](https://www.fao.org/fishery/en/collection/asfis/en) |
| ICES statistical rectangles | The `ices_rectangle` field of a [fishing zone](/reference/core/fishing-zone/) | [ICES](https://www.ices.dk/) |
| EU ERS and the code lists of the dialects | The field mappings (`NLD:`, `GBR:`, `EU3:`) and the coded values for presentation, state, and reasons | Regulation (EU) No 404/2011 and the ERS of each member state |
| EU marketing standards | The [fish freshness](/reference/enum/fish-freshness/) grades E, A, and B | Council Regulation (EC) No 2406/96 |
| UN/LOCODE | The convention for the [port code](/reference/core/port/) of 5 letters | [UNECE LOCODE](https://unece.org/trade/uncefact/unlocode) |
| NMEA 0183 and GNSS | The fix quality, the fix type, and the HDOP of a [position](/reference/core/measurement/position/) | The NMEA 0183 standard |
| PoseiDAT schemas | The normative data contract | [github.com/PoseiDAT/schemas](https://github.com/PoseiDAT/schemas), [`@poseidat/schemas`](https://www.npmjs.com/package/@poseidat/schemas), and the [Reference](/reference/) on this site |

## Related pages

- [Journal API](/journal-api/) is the overview of the rules for a service that stores journals.
- [The journal and its entries](/explanation/journal-and-entries/) explains the parts of a journal.
