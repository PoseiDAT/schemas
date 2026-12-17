---
title: Tutorials
description: Create a journal for SeaDragon, record a fishing trip, and send the entries to an in-memory HTTP receiver.
sidebar:
  order: 0
  label: Overview
---

Build a journal for `SeaDragon`, a fishing vessel, and follow a trip from departure to landing.
In the first four lessons, you’ll work on the sender side: writing, validating, and correcting entries.
In the fifth, you’ll build a receiver that accepts those entries over HTTP.

You’ll need Node.js 24 or later and a basic understanding of TypeScript.
Work through the lessons in order, using the same project folder throughout. Each lesson shows the output to expect as you go.

1. [Your first journal](/tutorials/first-journal/) (15 minutes). Set up the project, create a journal for `SeaDragon`, and write a script to validate it.
2. [Record a measurement](/tutorials/record-a-measurement/) (15 minutes). List the equipment on board, then record a position and an engine temperature. Write a script to validate the entries and check which devices produced the readings.
3. [Record a fishing trip](/tutorials/record-a-fishing-trip/) (20 minutes). Write four entries for one trip and validate each one against its own schema.
4. [Correct an entry](/tutorials/correct-an-entry/) (15 minutes). Fix a catch weight in a second revision and write a script that shows the latest revision of each entry in the `trip` folder.
5. [Build a small receiver](/tutorials/build-a-receiver/) (40 minutes). Build an HTTP service that applies selected journal API rules, stores accepted entries in memory, and returns them on request.
