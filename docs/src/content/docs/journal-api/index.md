---
title: Journal API
description: Learn which rules a PoseiDAT journal API must follow, which features are optional, and how to test your implementation.
sidebar:
  label: Overview
---

A **journal API** lets clients submit entries, retrieve a vessel’s records, and inspect the history of a correction.

The [schemas](/reference/) tell you whether a document is valid. The API rules tell you what to do with it. For example, a corrected catch report can pass schema validation and still be too old to accept if the journal already has a newer revision.

To conform, your API must meet the [requirements](/journal-api/requirements/). You can choose your own transport, framework, storage system, and authentication method.

## Device measurements

A single trip can generate thousands of position reports but only one departure and one arrival. That’s why [device measurements](/reference/entry/device-measurement/) often account for most of the entries your API handles.

Each measurement records what a device reported at a particular moment. Unlike a catch report, it’s immutable, except for a measurement of type `SCALE` ([rule E5](/journal-api/requirements/#e5-immutability)).

See [Measurements](/explanation/journal-and-entries/#measurements) for how a reading links to a device. To try it yourself, follow [Record a measurement](/tutorials/record-a-measurement/) or go straight to the guides [Create the equipment inventory](/how-to/create-the-equipment-inventory/) and [Log a GPS position](/how-to/log-a-gps-position/).

## Reading order

If you’re building a journal API, start with the data model and work through the rules before choosing an interface:

1. Read [The journal and its entries](/explanation/journal-and-entries/) and [Revisions and archiving](/explanation/revisions-and-archiving/) to see how the journal preserves earlier versions.
2. Use the [Requirements](/journal-api/requirements/) to implement journal access, the entry lifecycle, and validation.
3. Review the [Recommended capabilities](/journal-api/recommended-capabilities/) if you plan to offer filtering or give external clients access to journals.
4. Run the [Conformance samples](/journal-api/conformance-samples/) to check which submissions your API accepts and rejects.
5. Follow the [Recommended HTTP interface](/journal-api/http-interface/) if you need compatibility with the on-board uploader.

## Rule strengths

Each rule has a stable identifier and title, such as [E3. Duplicate revision](/journal-api/requirements/#e3-duplicate-revision). The samples use these identifiers to explain rejections.

In the requirements, **must** marks a condition for conformance. **Should** marks a strong recommendation. Your API can still conform without implementing a recommendation.

## Existing software

The PoseiDAT maintainers run a journal API. Its source code isn’t public, and you don’t need access to it to build or test your own implementation. The published requirements define conformance.

Vessels use a client called the **on-board uploader** to send entries to that service. When the connection drops at sea, the uploader queues entries locally and sends them one at a time when the vessel reconnects.
