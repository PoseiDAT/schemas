---
title: The standards behind PoseiDAT
description: The existing standards that PoseiDAT data uses for its codes, its identifiers, and its times.
sidebar:
  order: 5
---

PoseiDAT data uses existing standards. It does not invent its own codes.
This page explains where each standard appears in the data.
The [Glossary and standards](/glossary/#standards) page has the index of the standards, with a link to each source.

## ERS dialects

The member states of the EU each run their own implementation of the ERS (Electronic Recording and Reporting System).
The field codes of these implementations differ a little. Each implementation is a dialect.

The description of a schema property gives the mapping to each dialect, with a prefix for the dialect:

- `NLD:` for the Netherlands
- `GBR:` for the United Kingdom
- `EU3:` for ERS version 3

For example, the catch weight is `WT` in the NLD dialect and in the GBR dialect.
The [Fishing catch](/reference/core/fishing-catch/) reference page shows these mappings.

## Fishing gear

The codes of the [fishing gear types](/reference/enum/fishing-gear-type/) follow the FAO International Standard Statistical Classification of Fishing Gear (ISSCFG).
For example, `TBB` is a beam trawl and `OTB` is a bottom otter trawl.

## Fishing areas and zones

A [fishing zone](/reference/core/fishing-zone/) places a position at sea in more than one system:

- The FAO fishing areas are a hierarchy of area, subarea, division, subdivision, and unit.
  For example, `27.4.b` is the southern North Sea.
  The fields `fao_area` to `fao_unit` hold the levels.
- The ICES statistical rectangles are a grid of 0.5 degree latitude by 1 degree longitude.
  The reporting of the North-East Atlantic uses them. An example is the rectangle `37F4`.
- The EU effort zones are the areas of the fishing-effort regime that EU regulations define.
  Each zone has one letter from `A` to `Y`, without `I`. For example, `A` covers the ICES areas V and VI.
  The [Effort zone](/reference/enum/effort-zone/) reference page lists the letters.

## Ports

A [port](/reference/core/port/) code has 5 letters: a country code of 2 letters and a port code of 3 letters.
The codes follow the UN/LOCODE convention.
For example, `NLURK` is Urk and `BEANR` is Antwerp.

## Species

The species code of a catch is a free text in the schemas.
We recommend that you use the alpha-3 species codes of the FAO ASFIS list.
For example, `SOL` is common sole and `PLE` is European plaice.
[Design principles](/explanation/design-principles/#species-codes) explains why.

## Positions

A [position](/reference/core/measurement/position/) carries the quality data that a marine GNSS receiver reports.
This data is the fix quality, the fix type, the number of satellites, and the HDOP.
The HDOP gives the relative accuracy of the horizontal position.
The NMEA 0183 standard gives the meaning of the fix quality, the fix type, and the HDOP.
The [GNSS fix quality](/reference/enum/gnss-fix-quality/) and [GNSS fix type](/reference/enum/gnss-fix-type/) reference pages list the codes.

## Identifiers and times

Every identifier is a UUID of version 4.
Every time is in UTC in the RFC 3339 format, for example `2026-04-07T05:30:00Z`.

## Related pages

- [Glossary and standards](/glossary/) explains the terms and lists the sources of the standards.
- [Design principles](/explanation/design-principles/) gives the rules that the schemas follow.
