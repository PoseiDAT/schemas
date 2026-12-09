---
title: Conformance samples
description: Sample journals and entries with their expected outcomes, to test a journal API against the rules.
---

The conformance samples are fully synthetic journal entries with expected outcomes.
They serve as an informal conformance check: a journal API that accepts and rejects these submissions as stated here follows the [requirements](/journal-api/requirements/) for the rules that the samples cover.
All vessel data is fictional, while the port and species codes are real codes, used realistically.

You can download each file from this site, and each published version of the site holds the samples that passed the tests of that version.

## The manifest

The file [`manifest.json`](/conformance/manifest.json) is the machine-readable version of the expectations on this page.
It has three keys:

- `description` explains the keys of the manifest in words.
- `journals` lists the journal documents that a journal API must hold before it accepts the samples.
- `samples` lists each sample file with its expected outcome.

Each item of `samples` has these keys:

- `file` is the path of the sample below `/conformance/`, for example `trip/03-departure.json`.
- `schema` is `valid` or `invalid`. It states whether the file validates against the published PoseiDAT JSON Schemas.
- `outcome` is `accepted` or `rejected`. It states what a conforming journal API does with the submission.
- `rule` is the identifier of a rule on the [Requirements](/journal-api/requirements/) page. Only a rejected sample has it.
- `after` names a sample that the journal API must accept first, before the outcome applies. Only some rejected samples have it.

Every sample with the `schema` value `valid` validates against the [published PoseiDAT JSON Schemas](/reference/) (draft-07).
You can verify this with any draft-07 validator, using the schema that matches the `entry_type` of the sample.

## The journal documents

[Rule J1](/journal-api/requirements/#j1-administrative-provisioning) says that journals come from administrative processes, not from the API, so a client cannot create one.
Before you submit the samples, load the two journal documents into your journal API with your administrative process.

- [`journals/trip.json`](/conformance/journals/trip.json) is the journal of the trip samples and the rejection samples, `b7e2d1f0-3c4a-4b5d-8e6f-7a8b9c0d1e2f`.
- [`journals/minimal.json`](/conformance/journals/minimal.json) is the journal of the minimal samples, `f0e1d2c3-b4a5-4687-9899-aabbccddeeff`.

Each document holds the `journal_id` of its sample group and the vessel of that group.
Each document validates against the [Journal](/reference/core/journal/) schema.

## The trip narrative

The folder `trip/` holds one complete trip of the fictional vessel Nautilus (journal `b7e2d1f0-3c4a-4b5d-8e6f-7a8b9c0d1e2f`), submitted in file order.

| Number | File | What it tells |
| --- | --- | --- |
| 01 | [`01-vessel-registration.json`](/conformance/trip/01-vessel-registration.json) | The identity of the vessel (a singleton entry) |
| 02 | [`02-equipment-inventory.json`](/conformance/trip/02-equipment-inventory.json) | The GNSS receiver, fish-hold scale, and main engine installed (a singleton entry) |
| 03 | [`03-departure.json`](/conformance/trip/03-departure.json) | Departure from Urk (`NLURK`) to go fishing, with beam trawls on board |
| 04 | [`04-zone-enter.json`](/conformance/trip/04-zone-enter.json) | Entering the fishing zone (FAO 27.4.b, ICES rectangle 37F4) |
| 05 | [`05-device-measurement-temperature.json`](/conformance/trip/05-device-measurement-temperature.json) | Engine coolant temperature from the engine sensor declared in sample 02 |
| 06 | [`06-device-measurement-position.json`](/conformance/trip/06-device-measurement-position.json) | A GNSS position mid-tow, from the receiver declared in sample 02 |
| 07 | [`07-fishing-activity.json`](/conformance/trip/07-fishing-activity.json) | A two-hour beam-trawl tow with catches of sole and plaice |
| 08 | [`08-device-measurement-scale.json`](/conformance/trip/08-device-measurement-scale.json) | A scale weighing from haul 1, by the scale sensor declared in sample 02 |
| 09 | [`09-zone-exit.json`](/conformance/trip/09-zone-exit.json) | Leaving the fishing zone |
| 10 | [`10-end-of-fishing.json`](/conformance/trip/10-end-of-fishing.json) | Declaration that fishing has ceased for the trip |
| 11 | [`11-arrival.json`](/conformance/trip/11-arrival.json) | Arrival at Urk to land the catch, with the catch on board declared |
| 12 | [`12-route.json`](/conformance/trip/12-route.json) | A route planned by the ECS, independent of the trip sequence |

Every trip submission is expected to be accepted when the samples are applied in order to an empty journal.

The three device measurements deliberately cover three measurement types (a numeric temperature, a position, and a scale weighing), and every `device_id` that they carry resolves to a device declared in the equipment inventory of sample 02.
This is the traceability convention that [The journal and its entries](/explanation/journal-and-entries/#measurements) describes.
In real use, measurements make up most of the data volume, so this relation is worth mirroring in test data.

## Minimal entries

The folder `minimal/` holds one example for each entry type, carrying only the required fields, in a separate journal (`f0e1d2c3-b4a5-4687-9899-aabbccddeeff`).
They show the smallest schema-valid document for each type.
Each one is expected to be accepted into an empty journal, as far as the singleton rule ([E6](/journal-api/requirements/#e6-singleton-entry-types)) and the measurement rule ([E5](/journal-api/requirements/#e5-immutability)) permit.

| File | Entry type |
| --- | --- |
| [`arrival.json`](/conformance/minimal/arrival.json) | [Arrival](/reference/entry/arrival/) |
| [`departure.json`](/conformance/minimal/departure.json) | [Departure](/reference/entry/departure/) |
| [`device-measurement.json`](/conformance/minimal/device-measurement.json) | [Device measurement](/reference/entry/device-measurement/) |
| [`end-of-fishing.json`](/conformance/minimal/end-of-fishing.json) | [End of fishing activity](/reference/entry/end-of-fishing/) |
| [`equipment-inventory.json`](/conformance/minimal/equipment-inventory.json) | [Equipment inventory](/reference/entry/equipment-inventory/) |
| [`fishing-activity.json`](/conformance/minimal/fishing-activity.json) | [Fishing activity](/reference/entry/fishing-activity/) |
| [`route.json`](/conformance/minimal/route.json) | [Route](/reference/entry/route/) |
| [`vessel-registration.json`](/conformance/minimal/vessel-registration.json) | [Vessel registration](/reference/entry/vessel-registration/) |
| [`zone-enter.json`](/conformance/minimal/zone-enter.json) | [ZoneEnter](/reference/entry/zone-enter/) |
| [`zone-exit.json`](/conformance/minimal/zone-exit.json) | [ZoneExit](/reference/entry/zone-exit/) |

## Rejection samples

The folder `invalid/` holds submissions that a conforming journal API must reject, and the column Rule names the violated rule.
The column After names the trip sample that must have been accepted first; an empty After cell means that the sample needs no earlier sample.

| File | Rule | After | Why the journal API rejects it |
| --- | --- | --- | --- |
| [`schema-violation.json`](/conformance/invalid/schema-violation.json) | [V1](/journal-api/requirements/#v1-schema-validation) | | A departure without its required `trip` and `port` fields |
| [`duplicate-revision.json`](/conformance/invalid/duplicate-revision.json) | [E3](/journal-api/requirements/#e3-duplicate-revision) | [trip 03](/conformance/trip/03-departure.json) | The same `entry_id` and the same `revision` as the stored departure |
| [`backdated-revision.json`](/conformance/invalid/backdated-revision.json) | [E4](/journal-api/requirements/#e4-no-back-dating) | [trip 01](/conformance/trip/01-vessel-registration.json) | A `revision` older than the stored vessel-registration revision |
| [`immutable-revision.json`](/conformance/invalid/immutable-revision.json) | [E5](/journal-api/requirements/#e5-immutability) | [trip 08](/conformance/trip/08-device-measurement-scale.json) | A new revision of an entry stored as immutable |
| [`mutable-device-measurement.json`](/conformance/invalid/mutable-device-measurement.json) | [E5](/journal-api/requirements/#e5-immutability) | | A `device-measurement` submitted with `immutable: false` |
| [`duplicate-singleton.json`](/conformance/invalid/duplicate-singleton.json) | [E6](/journal-api/requirements/#e6-singleton-entry-types) | [trip 01](/conformance/trip/01-vessel-registration.json) | A second `vessel-registration` with a new `entry_id` in the same journal |

Every rejection sample except `schema-violation.json` is schema-valid: these submissions fail lifecycle rules, not validation.
Under [rule V3](/journal-api/requirements/#v3-distinguishable-failures), the two kinds of failure must be distinguishable.

## Access control scenario

For a journal API that provides the access control of the [Recommended capabilities](/journal-api/recommended-capabilities/) page, no sample file is needed, because the scenario is behavioral.

1. Give a client a grant for the Nautilus journal. Restrict the writable entry types of the grant to `["device-measurement"]`.
2. As that client, submit [`trip/08-device-measurement-scale.json`](/conformance/trip/08-device-measurement-scale.json). The journal API accepts it ([rule A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists)).
3. As that client, submit [`trip/03-departure.json`](/conformance/trip/03-departure.json). The journal API rejects it as an authorization failure, distinguishable from a validation failure ([rules A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) and [V3](/journal-api/requirements/#v3-distinguishable-failures)).
4. Deactivate the client. Every later operation of the client then fails ([rule A3](/journal-api/recommended-capabilities/#a3-mechanism-is-free-revocation-is-not)).

## Related pages

- [Requirements](/journal-api/requirements/) gives the rules that the samples test.
- [Recommended HTTP interface](/journal-api/http-interface/) gives the status code for each rejection over HTTP.
