---
title: Glossary and standards
description: The terms that the PoseiDAT pages use, and the standards that PoseiDAT data follows.
---

This page explains the terms of PoseiDAT and the journal API in a few words, and each term links to the page that explains it in full.
The second table lists the standards that PoseiDAT data follows.

## Terms

| Term | Meaning |
| --- | --- |
| [Archiving](/explanation/revisions-and-archiving/#archiving-entries) | Marking all revisions of an entry as withdrawn without deleting them. It is the only form of deletion of a journal API. |
| [Catch on board](/reference/entry/departure/) | The fish present on the vessel at the moment of an event, declared in departure, zone, and arrival entries. |
| [CFR](/reference/core/vessel/) | Community Fleet Register number: the EU-wide vessel identifier (a country code of 3 letters and 9 more characters). |
| [Client](/journal-api/recommended-capabilities/#a1-authenticated-clients-with-per-journal-grants) | An authenticated system that consumes or produces journal data, such as a vessel system, an aggregator, or a research platform. |
| [Discard](/reference/enum/reason-discard/) | Caught fish returned to the sea. A discard carries a coded reason. |
| [E-logbook](/explanation/purpose-and-origins/) | Electronic logbook: the digital replacement of the paper fishing logbook. |
| [Entry](/explanation/journal-and-entries/#entries) | One typed record in a journal, with one or more revisions. |
| [ERS](/explanation/purpose-and-origins/#the-existing-data-sources) | Electronic Reporting System, also called the Electronic Recording and Reporting System: the EU regime for electronic reporting of fishing activity to the authorities. |
| [Grant](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) | The access record of one client for one journal, with allowlists of the entry types that the client can read and the entry types that it can write. |
| [Haul or tow](/reference/entry/fishing-activity/) | One cycle of fishing gear from deployment to retrieval, recorded in a `fishing-activity` entry. |
| [Immutable entry](/journal-api/requirements/#e5-immutability) | An entry that accepts no further revisions. |
| [Journal](/explanation/journal-and-entries/) | The single, append-only logbook of one vessel. |
| [Landing](/reference/enum/reason-arrival/) | Bringing caught fish ashore, the usual reason for an arrival (`LAN`). |
| [Revision](/explanation/revisions-and-archiving/#revisions) | One version of an entry, identified by a UTC time in the RFC 3339 format that the client sets. |
| [Singleton entry](/journal-api/requirements/#e6-singleton-entry-types) | An entry type of which a journal holds at most one: `vessel-registration` and `equipment-inventory`. |
| [Transshipment](/reference/enum/reason-arrival/) | Transferring catch between vessels (`TRA`). |
| [Trip](/explanation/journal-and-entries/#trips) | One voyage from a departure to an arrival, expressed by entries that share trip details. |

## Standards

PoseiDAT data leans on existing standards rather than inventing its own codes, and [The standards behind PoseiDAT](/explanation/standards/) explains how the data uses them.

| Standard | Used for | Source |
| --- | --- | --- |
| JSON Schema draft-07 | The schema language of all PoseiDAT schemas | [json-schema.org](https://json-schema.org/specification-links#draft-7) |
| RFC 3339 | All timestamps, always in UTC | [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) |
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
