---
title: Conformance samples
description: Test your journal API with a fishing trip, a short example of each entry type, and submissions the API must reject.
---

Use these samples to check whether your journal API accepts and rejects entries for the right reasons. For example, the first submission of a departure should succeed. Submitting the same revision again must fail, even though the document still passes schema validation.

1. Set up the [two test journals](#the-journal-documents) with no entries.
2. Submit the [trip](#the-trip-narrative) and [minimal entries](#minimal-entries) in the order shown.
3. Submit the [rejection samples](#rejection-samples) and compare each error with the expected rule.

The samples cover specific [requirements](/journal-api/requirements/). Passing them doesn’t establish full conformance. The vessel data is fictional, but the port and species codes are real. Each published version of this site includes the sample files tested with that version.

## The manifest

To automate these checks, download [`manifest.json`](/conformance/manifest.json). It contains three keys:

- `description` explains how to read the manifest.
- `journals` lists the documents to load before you submit any entries.
- `samples` lists the submissions in order, along with their expected results.

Each item in `samples` describes one submission:

- `file`: The path relative to `/conformance/`, such as `trip/03-departure.json`.
- `schema`: Whether the document passes schema validation (`valid` or `invalid`).
- `outcome`: How the API handles the submission (`accepted` or `rejected`).
- `rule`: For rejected submissions only, the [rule](/journal-api/requirements/) that explains the rejection.
- `after`: For rejections that depend on an earlier entry, the file the API must accept first.

To check `schema` independently of the API, use a draft-07 validator with the [published schema](/reference/) for the document’s `entry_type`.

## The journal documents

Use your administrative process to load both [Journal](/reference/core/journal/) documents. Clients can’t create journals through the API ([J1](/journal-api/requirements/#j1-administrative-provisioning)).

- [`journals/trip.json`](/conformance/journals/trip.json) uses `b7e2d1f0-3c4a-4b5d-8e6f-7a8b9c0d1e2f` for the trip and rejection samples.
- [`journals/minimal.json`](/conformance/journals/minimal.json) uses `f0e1d2c3-b4a5-4687-9899-aabbccddeeff` for the minimal entries.

Both documents use the fictional vessel `Nautilus`. Keep the two test datasets separate by `journal_id`. Otherwise, the second registration and inventory would conflict with the first pair.

## The trip narrative

The `trip/` samples follow `Nautilus` from Urk to the fishing grounds and back. Submit the files in numerical order to the empty trip journal. Expect the API to accept all 12 submissions.

| Number | File | What the entry records |
| --- | --- | --- |
| 01 | [`01-vessel-registration.json`](/conformance/trip/01-vessel-registration.json) | Vessel registration details |
| 02 | [`02-equipment-inventory.json`](/conformance/trip/02-equipment-inventory.json) | The navigation system, fish hold scale, main engine, and their devices |
| 03 | [`03-departure.json`](/conformance/trip/03-departure.json) | Departure from Urk (`NLURK`) with two beam trawls on board |
| 04 | [`04-zone-enter.json`](/conformance/trip/04-zone-enter.json) | Entry into the fishing zone (FAO 27.4.b, ICES rectangle 37F4) |
| 05 | [`05-device-measurement-temperature.json`](/conformance/trip/05-device-measurement-temperature.json) | Engine coolant temperature |
| 06 | [`06-device-measurement-position.json`](/conformance/trip/06-device-measurement-position.json) | The vessel’s position halfway through the tow |
| 07 | [`07-fishing-activity.json`](/conformance/trip/07-fishing-activity.json) | A two-hour tow with a beam trawl and the estimated catch of sole and plaice |
| 08 | [`08-device-measurement-scale.json`](/conformance/trip/08-device-measurement-scale.json) | A scale reading for sole from the first haul |
| 09 | [`09-zone-exit.json`](/conformance/trip/09-zone-exit.json) | Exit from the fishing zone |
| 10 | [`10-end-of-fishing.json`](/conformance/trip/10-end-of-fishing.json) | The end of fishing for this trip |
| 11 | [`11-arrival.json`](/conformance/trip/11-arrival.json) | Return to Urk for landing, with the weight of each species on board |
| 12 | [`12-route.json`](/conformance/trip/12-route.json) | A route planned in the electronic chart system, independent of the trip sequence |
| 13 | [`13-device-measurement-scale-mutable.json`](/conformance/trip/13-device-measurement-scale-mutable.json) | A second weighing, submitted with `immutable: false` and only a haul number |
| 14 | [`14-device-measurement-scale-revision.json`](/conformance/trip/14-device-measurement-scale-revision.json) | A revision of sample 13 that links the weighing to the tow in sample 07 |

To trace the readings back to their devices, compare `device_id` in samples 05, 06, 08, 13, and 14 with the inventory in sample 02. Each ID identifies a specific sensor or receiver. See [Measurements](/explanation/journal-and-entries/#measurements) for why this matters.

## Minimal entries

The `minimal/` folder contains a short example of each entry type. These files focus on the required fields, though some also include optional fields such as `entry_datetime`.

Start with the empty minimal journal. Expect the API to accept all ten entries. The device measurement is [immutable](/journal-api/requirements/#e5-immutability), and the journal receives only [one registration and one inventory](/journal-api/requirements/#e6-singleton-entry-types).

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
| [`zone-enter.json`](/conformance/minimal/zone-enter.json) | [Zone entry](/reference/entry/zone-enter/) |
| [`zone-exit.json`](/conformance/minimal/zone-exit.json) | [Zone exit](/reference/entry/zone-exit/) |

## Rejection samples

The API must reject every submission in `invalid/`. Use the trip journal without clearing its entries. If you’re testing just one rejection, submit the file in the **After** column first. A blank cell means there’s no prerequisite.

| File | Rule | After | Why the journal API rejects it |
| --- | --- | --- | --- |
| [`schema-violation.json`](/conformance/invalid/schema-violation.json) | [V1](/journal-api/requirements/#v1-schema-validation) | | The departure is missing `trip` and `port`. |
| [`duplicate-revision.json`](/conformance/invalid/duplicate-revision.json) | [E3](/journal-api/requirements/#e3-duplicate-revision) | [trip 03](/conformance/trip/03-departure.json) | The departure repeats the stored `entry_id` and `revision`. |
| [`backdated-revision.json`](/conformance/invalid/backdated-revision.json) | [E4](/journal-api/requirements/#e4-no-back-dating) | [trip 01](/conformance/trip/01-vessel-registration.json) | The registration predates the stored revision. |
| [`immutable-revision.json`](/conformance/invalid/immutable-revision.json) | [E5](/journal-api/requirements/#e5-immutability) | [trip 08](/conformance/trip/08-device-measurement-scale.json) | The submission tries to revise an immutable scale reading. |
| [`duplicate-singleton.json`](/conformance/invalid/duplicate-singleton.json) | [E6](/journal-api/requirements/#e6-singleton-entry-types) | [trip 01](/conformance/trip/01-vessel-registration.json) | The journal already has a registration with a different `entry_id`. |

Only `schema-violation.json` fails schema validation. The other four documents pass validation but violate lifecycle rules. Clients must be able to tell these failures apart ([V3](/journal-api/requirements/#v3-distinguishable-failures)).

There’s no sample for a measurement of another type than `SCALE` with `immutable: false`, because [E5](/journal-api/requirements/#e5-immutability) allows an API to reject it or to store it as immutable.

## Access control scenario

If your API implements the [recommended access controls](/journal-api/recommended-capabilities/#access-control), run this scenario separately in a fresh test environment. Start with the trip journal but no entries, so the API won’t reject either submission as a duplicate.

1. Grant a client access to the trip journal. Set its write allowlist to `["device-measurement"]`.
2. As that client, submit [`trip/08-device-measurement-scale.json`](/conformance/trip/08-device-measurement-scale.json). The API accepts the reading ([A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists)).
3. Using the same client, submit [`trip/03-departure.json`](/conformance/trip/03-departure.json). The API rejects the departure because the client lacks permission. The response must distinguish this from a validation error ([A2](/journal-api/recommended-capabilities/#a2-entry-type-allowlists) and [V3](/journal-api/requirements/#v3-distinguishable-failures)).
4. Deactivate the client. All subsequent attempts to access journal data as that client fail ([A3](/journal-api/recommended-capabilities/#a3-mechanism-is-free-revocation-is-not)).

## Related pages

- Look up the [requirements](/journal-api/requirements/) each sample tests.
- Compare HTTP responses with the [recommended status codes](/journal-api/http-interface/#the-uploader-contract).
