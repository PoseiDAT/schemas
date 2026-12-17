---
title: The standards behind PoseiDAT
description: How to interpret PoseiDAT codes, ERS field mappings, position data, identifiers, and timestamps.
sidebar:
  order: 5
---

When you record a tow, you might use one coding system for the gear, another for the species, and several for the fishing grounds.
For links to the original specifications, see [Glossary and standards](/glossary/#standards).

## ERS dialects

Field codes in the Electronic Recording and Reporting System (ERS) can vary by country and version.
PoseiDAT calls these variants *dialects*.

Some property descriptions map PoseiDAT fields to ERS fields. Common prefixes include:

- `NLD:` for the Netherlands
- `GBR:` for the United Kingdom
- `EU3:` for ERS version 3

For example, the [Fishing catch](/reference/core/fishing-catch/) description for `weight` says `NLD: WT, GBR: WT`. Both dialects use `WT` for catch weight.
For `landing_weight`, the codes differ: `NLD: WT, GBR: GBRLWT, EU3: WL`.
You’ll also see version-specific prefixes such as `NLD3.3:`. The mappings don’t cover every field or dialect.

## Fishing gear

PoseiDAT uses the FAO International Standard Statistical Classification of Fishing Gear (ISSCFG) for [gear types](/reference/enum/fishing-gear-type/).
For example, `TBB` means beam trawl and `OTB` means bottom otter trawl.

## Fishing areas and zones

A [fishing zone](/reference/core/fishing-zone/) can describe the same location in several ways:

- **FAO fishing areas** range from broad areas to smaller subareas, divisions, subdivisions, and units. The fields `fao_area` through `fao_unit` store each level separately. For the Central North Sea (`27.4.b`), the area is `27`, the subarea is `4`, and the division is `b`.
- **ICES statistical rectangles** divide the North-East Atlantic into a grid of 0.5° latitude by 1° longitude. The `ices_rectangle` field holds the grid reference. For example, [ICES lists](https://intercatch.ices.dk/CS/Data/Reports/StrataDefinitionAreaList.aspx) `37F4` in the Central North Sea (`27.4.b`) and `33F2` in the Southern North Sea (`27.4.c`).
- **EU effort zones** define where particular rules on fishing effort apply. The [Effort zone](/reference/enum/effort-zone/) codes run from `A` to `Y`, excluding `I`. For example, `A` covers ICES areas V and VI.

## Ports

Use [UN/LOCODE](https://unlocode.unece.org/recommendation16/) for [port](/reference/core/port/) codes: a two-letter country code followed by a three-character location code.
For example, `NLURK` identifies Urk and `BEANR` identifies Antwerp. The location part can also include digits from `2` to `9`.

The schema only checks that `code` is a five-character string. It doesn’t check the characters or look up the port.

## Species

The catch schema accepts any string for the species code.
We [recommend FAO ASFIS alpha-3 codes](/explanation/design-principles/#species-codes), such as `SOL` for common sole and `PLE` for European plaice.

## Positions

Alongside latitude and longitude, a [position](/reference/core/measurement/position/) can include details from a marine GNSS receiver: [fix quality](/reference/enum/gnss-fix-quality/), [fix type](/reference/enum/gnss-fix-type/), the number of satellites used, and horizontal dilution of precision (HDOP).
These fields follow NMEA 0183 conventions.

HDOP describes how the positions of the satellites relative to the receiver affect horizontal precision.
A lower value indicates better satellite geometry. It doesn’t tell you the position error in meters.

## Identifiers and times

Use UUID v4 for PoseiDAT identifiers such as `journal_id` and `entry_id`.
Write timestamps in UTC using RFC 3339, for example `2026-04-07T05:30:00Z`.
The `uuid` and `date-time` formats alone don’t enforce the UUID version or require UTC.

## Related pages

- [Glossary and standards](/glossary/) defines the terms used here and links to the standards.
- [Design principles](/explanation/design-principles/) explains which conventions your application needs to enforce.
