import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { makeReaderFolder, matchOutput, normalize } from './harness.ts';
import type { ReaderFolder } from './harness.ts';

/** The reader's folder after lesson 1. */
function firstJournalFolder(): ReaderFolder {
  const folder = makeReaderFolder();
  folder.put('journal.json', 'examples/core/journal/minimal.json');
  folder.put('validate-journal.ts', 'samples/first-journal/validate-journal.ts');
  return folder;
}

test('normalize makes Ajv 7 and Ajv 8 text equal', () => {
  assert.equal(normalize("should have required property 'x'\r\n"), "must have required property 'x'\n");
  assert.equal(normalize('http://localhost:51234/entries'), 'http://localhost:3000/entries');
});

test('lesson 1: a valid journal', (t) => {
  const folder = firstJournalFolder();
  t.after(() => folder.dispose());

  const result = folder.run('validate-journal.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'The journal is valid.\n');
  matchOutput(result.stdout, 'samples/first-journal/output/valid.txt');
});

test('lesson 1: a journal without hull_number', (t) => {
  const folder = firstJournalFolder();
  t.after(() => folder.dispose());
  folder.put('journal.json', 'samples/first-journal/journal-without-hull-number.json');

  const result = folder.run('validate-journal.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('hull_number'), result.stdout);
  assert.equal(result.stdout.trimEnd().split('\n').length, 1, result.stdout);
  matchOutput(result.stdout, 'samples/first-journal/output/missing-hull-number.txt');
});

test('lesson 1: the script finds journal.json from another working directory', (t) => {
  const folder = firstJournalFolder();
  t.after(() => folder.dispose());

  const inFolder = folder.run('validate-journal.ts');
  const elsewhere = folder.run('validate-journal.ts', { cwd: tmpdir() });

  assert.equal(elsewhere.status, 0, elsewhere.stderr);
  assert.equal(elsewhere.stdout, inFolder.stdout);
});

/** The reader's folder after lesson 2. */
function recordTripFolder(): ReaderFolder {
  const folder = firstJournalFolder();
  folder.put('trip/departure.json', 'examples/entry/departure/fishing-trip.json');
  folder.put('trip/fishing-activity.json', 'examples/entry/fishing-activity/fishing-trip.json');
  folder.put('trip/end-of-fishing.json', 'examples/entry/end-of-fishing/fishing-trip.json');
  folder.put('trip/arrival.json', 'examples/entry/arrival/fishing-trip.json');
  folder.put('validate-trip.ts', 'samples/record-a-fishing-trip/validate-trip.ts');
  return folder;
}

test('lesson 2: four valid entries', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 4, result.stdout);
  for (const line of lines) assert.ok(line.endsWith(': valid'), line);
  matchOutput(result.stdout, 'samples/record-a-fishing-trip/output/valid.txt');
});

test('lesson 2: an unknown entry type', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());
  folder.put('trip/departure.json', 'samples/record-a-fishing-trip/departure-unknown-type.json');

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('departure.json: unknown entry type "depart"'), result.stdout);
  assert.equal(result.stdout.trimEnd().split('\n').filter((line) => line.endsWith(': valid')).length, 3, result.stdout);
  matchOutput(result.stdout, 'samples/record-a-fishing-trip/output/unknown-type.txt');
});

test('lesson 2: a file that is not JSON in trip/ is skipped', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());
  const clean = folder.run('validate-trip.ts');
  folder.write('trip/.DS_Store', '\u0000\u0000\u0000\u0001Bud1\u0000\u0000');

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, clean.stdout);
});

test('lesson 2: all entries share journal_id and trip_nr', () => {
  const read = (repoPath: string): { journal_id: string; trip: { trip_nr: string } } =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, '..', repoPath), 'utf8'));
  const journal = read('examples/core/journal/minimal.json');
  const entries = [
    read('examples/entry/departure/fishing-trip.json'),
    read('examples/entry/fishing-activity/fishing-trip.json'),
    read('examples/entry/end-of-fishing/fishing-trip.json'),
    read('examples/entry/arrival/fishing-trip.json'),
  ];

  for (const entry of entries) {
    assert.equal(entry.journal_id, journal.journal_id);
    assert.equal(entry.trip.trip_nr, '2021-011');
  }
});
