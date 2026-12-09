---
title: The standards behind PoseiDAT
description: The existing standards that PoseiDAT data uses for its codes, its identifiers, and its times.
sidebar:
  order: 5
---

PoseiDAT data leans on existing standards rather than inventing its own codes.
This page explains where each standard shows up in the data.
The [Glossary and standards](/glossary/#standards) page has the index of the standards, with a link to each source.

## ERS dialects

Each member state of the EU runs its own implementation of the ERS (Electronic Recording and Reporting System), and the field codes of these implementations differ a little.
Each implementation is called a dialect.

The description of a schema property carries the mapping to each dialect, with a prefix for the dialect:

- `NLD:` for the Netherlands
- `GBR:` for the United Kingdom
- `EU3:` for ERS version 3

For example, the catch weight is `WT` in both the NLD and the GBR dialect, as the [Fishing catch](/reference/core/fishing-catch/) reference page shows.

## Fishing gear

The codes of the [fishing gear types](/reference/enum/fishing-gear-type/) follow the FAO International Standard Statistical Classification of Fishing Gear (ISSCFG).
For example, `TBB` is a beam trawl and `OTB` is a bottom otter trawl.

## Fishing areas and zones

A [fishing zone](/reference/core/fishing-zone/) places a position at sea in more than one system at once:

- The FAO fishing areas are a hierarchy of area, subarea, division, subdivision, and unit.
  For example, `27.4.b` is the southern North Sea, and the fields `fao_area` to `fao_unit` hold the levels.
- The ICES statistical rectangles are a grid of 0.5 degree latitude by 1 degree longitude, used in the reporting of the North-East Atlantic.
  An example is the rectangle `37F4`.
- The EU effort zones are the areas of the fishing-effort regime that EU regulations define.
  Each zone has one letter from `A` to `Y`, without `I`. For example, `A` covers the ICES areas V and VI.
  The [Effort zone](/reference/enum/effort-zone/) reference page lists the letters.

## Ports

A [port](/reference/core/port/) code has 5 letters: a country code of 2 letters and a port code of 3 letters, following the UN/LOCODE convention.
For example, `NLURK` is Urk and `BEANR` is Antwerp.

## Species

The species code of a catch is free text in the schemas, and the alpha-3 species codes of the FAO ASFIS list are the recommended vocabulary.
For example, `SOL` is common sole and `PLE` is European plaice.
[Design principles](/explanation/design-principles/#species-codes) explains why.

## Positions

A [position](/reference/core/measurement/position/) carries the quality data that a marine GNSS receiver reports: the fix quality, the fix type, the number of satellites, and the HDOP.
The HDOP gives the relative accuracy of the horizontal position.
The NMEA 0183 standard gives the meaning of the fix quality, the fix type, and the HDOP, and the [GNSS fix quality](/reference/enum/gnss-fix-quality/) and [GNSS fix type](/reference/enum/gnss-fix-type/) reference pages list the codes.

## Identifiers and times

Every identifier is a UUID of version 4, and every time is in UTC in the RFC 3339 format, for example `2026-04-07T05:30:00Z`.

## Related pages

- [Glossary and standards](/glossary/) explains the terms and lists the sources of the standards.
- [Design principles](/explanation/design-principles/) gives the rules that the schemas follow.
