import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { makeReaderFolder, matchedOutputs, matchOutput, normalize } from './harness.ts';
import type { ReaderFolder } from './harness.ts';
import { codeBlocks, rawImports, readPage, readPages, tsBlocks } from './pages.ts';
import { lessonFiles, putReaderFiles, vesselGuideFiles } from './reader-files.ts';
import { receiverFolder, receiverPort, startReceiver } from './receiver.ts';
import type { Answer, Receiver } from './receiver.ts';
import { EntryStore } from './build-a-receiver/store.ts';

/** The reader's folder after lesson 1. */
function firstJournalFolder(): ReaderFolder {
  const folder = makeReaderFolder();
  putReaderFiles(folder, lessonFiles, ['journal.json', 'validate-journal.ts']);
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

/** The reader's folder after lesson 2, with the files that `readerPaths` names. */
function recordMeasurementFolder(readerPaths: string[] = [
  'measurements/equipment-inventory.json',
  'measurements/position.json',
  'measurements/temperature.json',
  'validate-measurements.ts',
]): ReaderFolder {
  const folder = firstJournalFolder();
  putReaderFiles(folder, lessonFiles, readerPaths);
  return folder;
}

/** Reads a JSON file of the reader's folder. */
function readReaderJson(folder: ReaderFolder, readerPath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(folder.dir, readerPath), 'utf8')) as Record<string, unknown>;
}

test('lesson 2: the inventory and the position are valid', (t) => {
  const folder = recordMeasurementFolder(['measurements/equipment-inventory.json', 'measurements/position.json', 'validate-measurements.ts']);
  t.after(() => folder.dispose());

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'equipment-inventory.json: valid\nposition.json: valid\n');
  matchOutput(result.stdout, 'samples/record-a-measurement/output/position-only.txt');
});

test('lesson 2: three valid files', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'equipment-inventory.json: valid\nposition.json: valid\ntemperature.json: valid\n');
  matchOutput(result.stdout, 'samples/record-a-measurement/output/valid.txt');
});

test('lesson 2: a device_id that is not in the inventory', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  // The page tells the reader to put the equipment_id of the GNSS in device_id.
  const inventory = readReaderJson(folder, 'measurements/equipment-inventory.json') as { equipment: { equipment_id: string }[] };
  const equipmentId = inventory.equipment[0]?.equipment_id ?? '';
  const position = readReaderJson(folder, 'measurements/position.json');
  position.device_id = equipmentId;
  folder.write('measurements/position.json', JSON.stringify(position, null, 2) + '\n');

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  // The entry stays valid for the schema. The script adds one line for the unknown device.
  assert.deepEqual(lines.filter((line) => line.endsWith(': valid')), ['equipment-inventory.json: valid', 'position.json: valid', 'temperature.json: valid']);
  const problems = lines.filter((line) => !line.endsWith(': valid'));
  assert.equal(problems.length, 1, result.stdout);
  assert.ok(problems[0]?.startsWith('position.json: '), result.stdout);
  assert.ok(problems[0]?.includes(equipmentId), result.stdout);
  matchOutput(result.stdout, 'samples/record-a-measurement/output/unknown-device.txt');
});

test('lesson 2: a measurement with immutable false', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  const temperature = readReaderJson(folder, 'measurements/temperature.json');
  temperature.immutable = false;
  folder.write('measurements/temperature.json', JSON.stringify(temperature, null, 2) + '\n');

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  // The entry is valid for the schema. The script reports rule E5.
  assert.ok(lines.includes('temperature.json: valid'), result.stdout);
  const problems = lines.filter((line) => !line.endsWith(': valid'));
  assert.equal(problems.length, 1, result.stdout);
  assert.ok(problems[0]?.startsWith('temperature.json: '), result.stdout);
  assert.ok(problems[0]?.includes('immutable'), result.stdout);
  assert.ok(problems[0]?.includes('E5'), result.stdout);
  matchOutput(result.stdout, 'samples/record-a-measurement/output/mutable.txt');
});

test('lesson 2: a file that is not JSON in measurements/ is skipped', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  const clean = folder.run('validate-measurements.ts');
  folder.write('measurements/.DS_Store', '\u0000\u0000\u0000\u0001Bud1\u0000\u0000');

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, clean.stdout);
});

test('lesson 2: a .json file with a syntax error is named, and the other files are reported', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  // A typing mistake of the reader: the last brace is missing.
  const position = readFileSync(join(folder.dir, 'measurements/position.json'), 'utf8');
  folder.write('measurements/position.json', position.trimEnd().slice(0, -1));

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'equipment-inventory.json: valid',
    'position.json: not valid JSON',
    'temperature.json: valid',
  ]);
});

test('lesson 2: without an inventory file, the script says so once', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  folder.remove('measurements/equipment-inventory.json');

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.deepEqual(lines.filter((line) => line.endsWith(': valid')), ['position.json: valid', 'temperature.json: valid']);
  const problems = lines.filter((line) => !line.endsWith(': valid'));
  assert.equal(problems.length, 1, result.stdout);
  assert.ok(problems[0]?.includes('No valid equipment inventory'), result.stdout);
});

test('lesson 2: an inventory that is not valid supplies no devices', (t) => {
  const folder = recordMeasurementFolder();
  t.after(() => folder.dispose());
  // equipment is not an array. The schema rejects it, and the script does not stop.
  const inventory = readReaderJson(folder, 'measurements/equipment-inventory.json');
  inventory.equipment = 'GNSS';
  folder.write('measurements/equipment-inventory.json', JSON.stringify(inventory, null, 2) + '\n');

  const result = folder.run('validate-measurements.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.ok(lines[0]?.startsWith('equipment-inventory.json: 1 errors'), result.stdout);
  assert.ok(lines.includes('position.json: valid'), result.stdout);
  assert.ok(lines.includes('temperature.json: valid'), result.stdout);
  assert.equal(lines.filter((line) => line.includes('No valid equipment inventory')).length, 1, result.stdout);
  assert.ok(!result.stdout.includes('is not a device'), result.stdout);
});

test('lesson 2: each device_id of a measurement is a device of the inventory', () => {
  const read = (repoPath: string): Record<string, unknown> =>
    JSON.parse(readFileSync(resolve(import.meta.dirname, '..', repoPath), 'utf8')) as Record<string, unknown>;
  const journal = read('examples/core/journal/minimal.json');
  const inventory = read('examples/entry/equipment-inventory/gnss-and-engine.json') as { journal_id: string; equipment: { devices: { device_id: string }[] }[] };
  const deviceIds = new Set(inventory.equipment.flatMap((equipment) => equipment.devices.map((device) => device.device_id)));
  const measurements = [
    read('examples/entry/device-measurement/position.json'),
    read('examples/entry/device-measurement/temperature.json'),
  ];

  assert.equal(inventory.journal_id, journal.journal_id);
  for (const measurement of measurements) {
    assert.equal(measurement.journal_id, journal.journal_id);
    assert.equal(measurement.immutable, true);
    assert.ok(deviceIds.has(String(measurement.device_id)), String(measurement.device_id));
  }
});

/** The reader's folder after lesson 3, without the files of lesson 2. */
function recordTripFolder(): ReaderFolder {
  const folder = firstJournalFolder();
  putReaderFiles(folder, lessonFiles, [
    'trip/departure.json',
    'trip/fishing-activity.json',
    'trip/end-of-fishing.json',
    'trip/arrival.json',
    'validate-trip.ts',
  ]);
  return folder;
}

test('lesson 3: validate-trip.ts with only the departure in trip/', (t) => {
  const folder = firstJournalFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['trip/departure.json', 'validate-trip.ts']);

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'departure.json: valid\n');
  matchOutput(result.stdout, 'samples/record-a-fishing-trip/output/departure-only.txt');
});

test('lesson 3: four valid entries', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 4, result.stdout);
  for (const line of lines) assert.ok(line.endsWith(': valid'), line);
  matchOutput(result.stdout, 'samples/record-a-fishing-trip/output/valid.txt');
});

test('lesson 3: an unknown entry type', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());
  folder.put('trip/departure.json', 'samples/record-a-fishing-trip/departure-unknown-type.json');

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('departure.json: unknown entry type "depart"'), result.stdout);
  assert.equal(result.stdout.trimEnd().split('\n').filter((line) => line.endsWith(': valid')).length, 3, result.stdout);
  matchOutput(result.stdout, 'samples/record-a-fishing-trip/output/unknown-type.txt');
});

test('lesson 3: a file that is not JSON in trip/ is skipped', (t) => {
  const folder = recordTripFolder();
  t.after(() => folder.dispose());
  const clean = folder.run('validate-trip.ts');
  folder.write('trip/.DS_Store', '\u0000\u0000\u0000\u0001Bud1\u0000\u0000');

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, clean.stdout);
});

test('lesson 3: all entries share journal_id and trip_nr', () => {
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

/** The reader's folder after lesson 4, step 3: the trip, the correction and the view. */
function correctedTripFolder(): ReaderFolder {
  const folder = recordTripFolder();
  putReaderFiles(folder, lessonFiles, ['trip/fishing-activity-revision-2.json', 'journal-view.ts']);
  return folder;
}

test('lesson 4: the view shows the corrected weight', (t) => {
  const folder = correctedTripFolder();
  t.after(() => folder.dispose());

  const result = folder.run('journal-view.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('302'), result.stdout);
  assert.ok(!result.stdout.includes('320'), result.stdout);
  assert.equal(result.stdout.trimEnd().split('\n').length, 4, result.stdout);
  matchOutput(result.stdout, 'samples/correct-an-entry/output/after-correction.txt');
});

test('lesson 4: a revision of the immutable departure is ignored', (t) => {
  const folder = correctedTripFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['trip/departure-revision-2.json']);

  const result = folder.run('journal-view.ts');

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  const departureLine = lines.find((line) => line.startsWith('departure:'));
  assert.ok(departureLine !== undefined && departureLine.includes('2021-03-08T04:00:00Z') && departureLine.includes('1 revision'), result.stdout);
  assert.ok(!departureLine.includes('NLHAR'), result.stdout);
  const ignored = lines.filter((line) => line.includes('immutable'));
  assert.equal(ignored.length, 1, result.stdout);
  assert.ok(ignored[0]?.includes('departure-revision-2.json'), result.stdout);
  matchOutput(result.stdout, 'samples/correct-an-entry/output/after-refused-revision.txt');
});

test('lesson 4: revisions compare as times', (t) => {
  const folder = correctedTripFolder();
  t.after(() => folder.dispose());
  const revision2 = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'examples/entry/fishing-activity/fishing-trip-revision-2.json'), 'utf8'));
  // 16:00+02:00 is 14:00Z. It is earlier than 15:00Z, but it sorts later as text.
  revision2.revision = '2021-03-08T16:00:00+02:00';
  revision2.tow.catches[0].weight = 999;
  folder.write('trip/fishing-activity-revision-3.json', JSON.stringify(revision2, null, 2));

  const result = folder.run('journal-view.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes('302'), result.stdout);
  assert.ok(!result.stdout.includes('999'), result.stdout);
  assert.ok(result.stdout.includes('3 revisions'), result.stdout);
});

test('lesson 4: a file that is not JSON in trip/ is skipped', (t) => {
  const folder = correctedTripFolder();
  t.after(() => folder.dispose());
  const clean = folder.run('journal-view.ts');
  folder.write('trip/.DS_Store', '\u0000\u0000\u0000\u0001Bud1\u0000\u0000');

  const result = folder.run('journal-view.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, clean.stdout);
});

test('lesson 4: the refused revision is valid for the Departure schema', (t) => {
  const folder = correctedTripFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['trip/departure-revision-2.json']);

  const result = folder.run('validate-trip.ts');

  assert.equal(result.status, 0, result.stderr);
  const line = result.stdout.split('\n').find((candidate) => candidate.startsWith('departure-revision-2.json'));
  assert.ok(line !== undefined && line.endsWith(': valid'), result.stdout);
});

// Lesson 5: the store, the entry classes, and the receiver.

const journalId = '6f1c2a52-8d3b-4a0e-9c1f-5b7e2d4a9c10';

/** A complete entry for the store tests. Only the properties that the store reads. */
function storeEntry(entryId: string, revision: string, immutable: boolean, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    journal_id: journalId,
    entry_id: entryId,
    entry_type: 'fishing-activity',
    revision,
    immutable,
    ...extra,
  };
}

test('store: list() gives every revision in the order of acceptance, latest() the newest revision', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T04:00:00Z', false, { entry_type: 'departure' })), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T11:30:00Z', false, { weight: 320 })), { stored: true });
  // 17:00+02:00 is 15:00Z. It is later than 11:30Z.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T17:00:00+02:00', false, { weight: 302 })), { stored: true });
  assert.deepEqual(store.add(storeEntry('c', '2021-03-08T12:00:00Z', false, { journal_id: 'another-journal' })), { stored: true });

  assert.deepEqual(store.list(journalId).map((item) => [item.entry_id, item.revision]), [
    ['a', '2021-03-08T04:00:00Z'],
    ['b', '2021-03-08T11:30:00Z'],
    ['b', '2021-03-08T17:00:00+02:00'],
  ]);
  const latest = store.latest('b');
  assert.equal(latest?.entry.weight, 302);
  assert.equal(latest?.journal_id, journalId);
  assert.equal(latest?.entry_type, 'fishing-activity');
  assert.equal(latest?.immutable, false);
  assert.equal(store.latest('unknown'), undefined);
  assert.deepEqual(store.revisions('b').map((item) => item.entry.weight), [320, 302]);
  assert.deepEqual(store.list('another-journal').map((item) => item.entry_id), ['c']);
  assert.deepEqual(store.list('no-such-journal'), []);
});

test('store: E3 refuses the same revision time twice, also with another offset, also for an immutable entry', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: false, rule: 'E3' });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T17:00:00+02:00', false, { weight: 1 })), { stored: false, rule: 'E3' });
  // The same time for another entry is no duplicate.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.equal(store.revisions('a').length, 1);

  // E3 comes before E5: a second upload of an immutable entry is a duplicate.
  const measurement = { entry_type: 'device-measurement' };
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T09:15:00Z', true, measurement)), { stored: true });
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T09:15:00Z', true, measurement)), { stored: false, rule: 'E3' });
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T11:15:00+02:00', true, measurement)), { stored: false, rule: 'E3' });
  // Also a duplicate with immutable false is E3, not the measurement part of E5.
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T09:15:00Z', false, measurement)), { stored: false, rule: 'E3' });
  assert.equal(store.revisions('m').length, 1);
});

test('store: E4 refuses a revision that is older than the newest stored one', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T11:30:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T12:00:00Z', false)), { stored: false, rule: 'E4' });
  // 16:00+02:00 is 14:00Z. It is earlier than 15:00Z, but it sorts later as text.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T16:00:00+02:00', false)), { stored: false, rule: 'E4' });
  assert.deepEqual(store.revisions('a').map((item) => item.revision), ['2021-03-08T11:30:00Z', '2021-03-08T15:00:00Z']);
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T16:00:00Z', false)), { stored: true });
});

test('store: E5 refuses a newer revision once a stored revision is immutable, and refuses a device-measurement with immutable false', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T04:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T06:00:00Z', true)), { stored: false, rule: 'E5' });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T07:00:00Z', false)), { stored: false, rule: 'E5' });
  // E5 comes before E4: an older revision of an immutable entry is refused by E5.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T03:00:00Z', false)), { stored: false, rule: 'E5' });
  assert.equal(store.revisions('a').length, 1);

  // A mutable entry that becomes immutable with its second revision.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T04:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T05:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T06:00:00Z', false)), { stored: false, rule: 'E5' });

  // A device-measurement is immutable, also as the first revision of an entry.
  const measurement = { entry_type: 'device-measurement', value: { type: 'TEMPERATURE' } };
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T09:15:00Z', false, measurement)), { stored: false, rule: 'E5' });
  assert.deepEqual(store.revisions('m'), []);
  assert.deepEqual(store.add(storeEntry('m', '2021-03-08T09:15:00Z', true, measurement)), { stored: true });

  // A scale measurement accepts revisions until one of them is immutable.
  const scale = { entry_type: 'device-measurement', value: { type: 'SCALE' } };
  assert.deepEqual(store.add(storeEntry('s', '2021-03-08T09:15:00Z', false, scale)), { stored: true });
  assert.deepEqual(store.add(storeEntry('s', '2021-03-08T09:30:00Z', true, scale)), { stored: true });
  assert.deepEqual(store.add(storeEntry('s', '2021-03-08T09:45:00Z', false, scale)), { stored: false, rule: 'E5' });
});

test('store: E6 refuses a second vessel-registration and a second equipment-inventory with another entry_id in the same journal, accepts one in another journal, and accepts a newer revision of the first', () => {
  const store = new EntryStore();

  for (const entryType of ['vessel-registration', 'equipment-inventory']) {
    const type = { entry_type: entryType };
    assert.deepEqual(store.add(storeEntry(`${entryType}-1`, '2021-03-08T03:00:00Z', false, type)), { stored: true });
    assert.deepEqual(store.add(storeEntry(`${entryType}-2`, '2021-03-08T04:00:00Z', false, type)), { stored: false, rule: 'E6' });
    assert.deepEqual(store.add(storeEntry(`${entryType}-3`, '2021-03-08T04:00:00Z', false, { ...type, journal_id: 'another-journal' })), { stored: true });
    assert.deepEqual(store.add(storeEntry(`${entryType}-1`, '2021-03-08T05:00:00Z', false, type)), { stored: true });
    assert.deepEqual(store.revisions(`${entryType}-2`), []);
  }
  // Other entry types have no limit.
  assert.deepEqual(store.add(storeEntry('f-1', '2021-03-08T03:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('f-2', '2021-03-08T03:00:00Z', false)), { stored: true });
});

test('store: an archived entry is not in list() by default, is in list() with includeArchived, and a second archive answers already-archived', () => {
  const store = new EntryStore();
  store.add(storeEntry('a', '2021-03-08T11:30:00Z', false));
  store.add(storeEntry('a', '2021-03-08T15:00:00Z', false));
  store.add(storeEntry('b', '2021-03-08T12:00:00Z', false));

  assert.equal(store.isArchived('a'), false);
  assert.equal(store.archive('a'), 'archived');
  assert.equal(store.archive('a'), 'already-archived');
  assert.equal(store.archive('unknown'), 'unknown');
  assert.equal(store.isArchived('a'), true);
  assert.equal(store.isArchived('unknown'), false);

  assert.deepEqual(store.list(journalId).map((item) => item.entry_id), ['b']);
  assert.deepEqual(store.list(journalId, { includeArchived: true }).map((item) => item.entry_id), ['a', 'a', 'b']);
  // Archiving removes nothing.
  assert.equal(store.revisions('a').length, 2);
  assert.equal(store.latest('a')?.revision, '2021-03-08T15:00:00Z');
});

test('store: a new revision of an archived entry is stored and stays archived', () => {
  const store = new EntryStore();
  store.add(storeEntry('a', '2021-03-08T11:30:00Z', false));
  store.archive('a');

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.equal(store.isArchived('a'), true);
  assert.equal(store.latest('a')?.revision, '2021-03-08T15:00:00Z');
  assert.deepEqual(store.list(journalId), []);
  assert.equal(store.list(journalId, { includeArchived: true }).length, 2);
  // The lifecycle rules still count the archived revisions.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: false, rule: 'E3' });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T12:00:00Z', false)), { stored: false, rule: 'E4' });
});

test('store: E6 still counts an archived singleton entry', () => {
  const store = new EntryStore();
  const inventory = { entry_type: 'equipment-inventory' };
  store.add(storeEntry('i-1', '2021-03-08T03:00:00Z', false, inventory));
  store.archive('i-1');

  assert.deepEqual(store.add(storeEntry('i-2', '2021-03-08T04:00:00Z', false, inventory)), { stored: false, rule: 'E6' });
  assert.deepEqual(store.revisions('i-2'), []);
});

test('store: keeps a rejected entry with its reason and its errors', () => {
  const store = new EntryStore();
  const entry = { entry_type: 'arrival' };
  const errors = [{ path: '', message: "must have required property 'port'", params: { missingProperty: 'port' } }];

  assert.deepEqual(store.rejected(), []);
  store.reject(entry, 'V1', errors);
  store.reject('not json', 'V1');

  assert.deepEqual(store.rejected(), [
    { entry, reason: 'V1', errors },
    { entry: 'not json', reason: 'V1', errors: [] },
  ]);
  assert.deepEqual(store.list(journalId), []);
});

test('store: refuses a revision time that it cannot read', () => {
  const store = new EntryStore();
  // Date.parse cannot read this text.
  const unreadable = '2021-03-08T17:00:00+02';
  assert.ok(Number.isNaN(Date.parse(unreadable)));
  // Date.parse reads a text without an offset in the time zone of the computer. This store refuses it.
  const noOffset = '2021-03-08T10:00:00';
  const refused = { stored: false, rule: null, reason: 'unreadable-revision' };

  for (const revision of [unreadable, noOffset, '2021-03-08T10:00:00.000', '2021-03-08T10:00:00+0200']) {
    assert.deepEqual(store.add(storeEntry('a', revision, false)), refused, revision);
  }
  assert.deepEqual(store.revisions('a'), []);

  // Also after a readable revision, and before the rules E3 to E6.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', unreadable, false)), refused);
  assert.deepEqual(store.add(storeEntry('a', noOffset, false)), refused);
  assert.deepEqual(store.add(storeEntry('m', unreadable, false, { entry_type: 'device-measurement' })), refused);
  assert.equal(store.latest('a')?.revision, '2021-03-08T15:00:00Z');

  // A time with Z, with an offset, and with fractions of a second is readable.
  // RFC 3339 also permits a lowercase z, and Date.parse reads it.
  for (const [entryId, revision] of [['b', '2021-03-08T10:00:00Z'], ['c', '2021-03-08T12:00:00+02:00'], ['d', '2021-03-08T10:00:00.5-01:30'], ['e', '2021-03-08T10:00:00z']]) {
    assert.deepEqual(store.add(storeEntry(entryId ?? '', revision ?? '', false)), { stored: true }, revision);
  }
  // A lowercase z names the same instant as Z (rule E3).
  assert.deepEqual(store.add(storeEntry('e', '2021-03-08T10:00:00Z', false)), { stored: false, rule: 'E3' });
});

test('store: refuses an entry_id that is stored in another journal, before the rules E3 to E6', () => {
  const store = new EntryStore();
  const otherJournal = { journal_id: 'another-journal' };
  const refused = { stored: false, rule: null, reason: 'other-journal' };

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T11:30:00Z', true)), { stored: true });
  // A newer revision, the same revision (E3), and an older revision (E4), each in another journal.
  for (const revision of ['2021-03-08T15:00:00Z', '2021-03-08T11:30:00Z', '2021-03-08T10:00:00Z']) {
    assert.deepEqual(store.add(storeEntry('a', revision, false, otherJournal)), refused, revision);
  }
  assert.deepEqual(store.list('another-journal'), []);
  assert.equal(store.revisions('a').length, 1);
  // The unreadable revision time comes first.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00', false, otherJournal)), { stored: false, rule: null, reason: 'unreadable-revision' });
});

const entryTypes = [
  'arrival',
  'departure',
  'device-measurement',
  'end-of-fishing',
  'equipment-inventory',
  'fishing-activity',
  'route',
  'vessel-registration',
  'zone-enter',
  'zone-exit',
];

test('entryFor: knows the ten entry types and no other', (t) => {
  const folder = makeReaderFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['entry-classes.ts']);
  const unknownTypes = ['depart', 'base-entry', 'constructor', 'toString', '__proto__', 'hasOwnProperty', ''];
  folder.write('probe.ts', [
    "import { entryFor } from './entry-classes.ts';",
    `const types = ${JSON.stringify([...entryTypes, ...unknownTypes])};`,
    'const result = [];',
    'for (const type of types) {',
    '  const document = { entry_type: type };',
    '  const entry = entryFor(document);',
    "  result.push([type, entry === undefined ? null : { typeAfter: document.entry_type, errors: entry.validate().length }]);",
    '}',
    "result.push(['(absent)', entryFor({}) === undefined ? null : 'found']);",
    "result.push(['(number)', entryFor({ entry_type: 1 }) === undefined ? null : 'found']);",
    'console.log(JSON.stringify(result));',
    '',
  ].join('\n'));

  const run = folder.run('probe.ts');

  assert.equal(run.status, 0, run.stderr);
  const result = new Map(JSON.parse(run.stdout) as [string, { typeAfter: string; errors: number } | null][]);
  assert.equal(result.size, entryTypes.length + unknownTypes.length + 2);
  for (const type of entryTypes) {
    // The constructor of a class writes its own type. The same type means the right class.
    assert.equal(result.get(type)?.typeAfter, type, type);
    assert.ok((result.get(type)?.errors ?? 0) > 0, type);
  }
  for (const type of [...unknownTypes, '(absent)', '(number)']) assert.equal(result.get(type), null, type);
});

// The receiver. startReceiver, receiverFolder and receiverPort are in receiver.ts.

const departureId = '1b0c5e2a-7d14-4f6b-9a3e-2c8d5f1a7b01';
const fishingActivityId = '2c1d6f3b-8e25-4a7c-8b4f-3d9e6a2b8c02';
const inventoryId = '5f4a9c6e-1b58-4d0f-9e7c-6a2b9d5e1f05';
const positionId = '6a5b0d7f-2c69-4e1a-8f8d-7b3c0e6f2a06';
const storedAnswer = { code: 200, message: 'The entry is stored.', warning: [] };

/** The path of an output file of the lesson, below docs/. */
function receiverOutput(name: string): string {
  return `samples/build-a-receiver/output/${name}`;
}

/** Reads a file below docs/ as JSON. */
function readDocsJson(repoPath: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(import.meta.dirname, '..', repoPath), 'utf8')) as Record<string, unknown>;
}

/** Asserts the status, and the code and error.rule of an error answer. Returns the parsed body. */
function assertRefused(answer: Answer, status: number, rule: string | undefined): Record<string, unknown> & { error?: Record<string, unknown> } {
  assert.equal(answer.status, status, answer.body);
  const body = JSON.parse(answer.body) as Record<string, unknown> & { error?: Record<string, unknown> };
  assert.equal(body.code, status, answer.body);
  assert.equal(typeof body.message, 'string', answer.body);
  assert.equal(body.error?.rule, rule, answer.body);
  return body;
}

/** Asserts that an answer is the success answer of a submission. */
function assertStored(answer: Answer): void {
  assert.equal(answer.status, 200, answer.body);
  assert.deepEqual(JSON.parse(answer.body), storedAnswer);
}

/** Posts a file of the reader's folder with some properties changed. */
function sendChanged(receiver: Receiver, readerPath: string, changes: Record<string, unknown>): Promise<Answer> {
  return receiver.post(JSON.stringify({ ...readReaderJson(receiver.folder, readerPath), ...changes }));
}

test('lesson 5: the requests of the page, in page order', async (t) => {
  const receiver = await startReceiver(t);
  assert.ok(receiver.stdout().includes(journalId), receiver.stdout());
  matchOutput(receiver.stdout(), receiverOutput('start.txt'));

  // Steps 4 and 5: the four entries of lesson 3. Each answer is the same.
  for (const name of ['departure', 'fishing-activity', 'end-of-fishing', 'arrival']) {
    const answer = await receiver.send(`trip/${name}.json`);
    assertStored(answer);
    assert.ok(answer.body.endsWith('}\n'), answer.body);
    matchOutput(answer.body, receiverOutput('stored.txt'));
  }

  // Step 6: an arrival without port.
  const withoutPort = await receiver.send('refused/arrival-without-port.json');
  const issues = assertRefused(withoutPort, 422, 'V1').error?.issues as { path: string; params: unknown }[];
  assert.equal(issues.length, 1, withoutPort.body);
  assert.deepEqual(Object.keys(issues[0] ?? {}), ['path', 'message', 'params']);
  assert.equal(issues[0]?.path, '');
  assert.deepEqual(issues[0]?.params, { missingProperty: 'port' });
  matchOutput(withoutPort.body, receiverOutput('arrival-without-port.txt'));

  // Step 7: the corrections of lesson 4.
  const revision2 = await receiver.send('trip/fishing-activity-revision-2.json');
  assertStored(revision2);
  matchOutput(revision2.body, receiverOutput('stored.txt'));
  const again = await receiver.send('trip/fishing-activity-revision-2.json');
  assertRefused(again, 400, 'E3');
  matchOutput(again.body, receiverOutput('fishing-activity-revision-2-again.txt'));
  const immutable = await receiver.send('trip/departure-revision-2.json');
  assertRefused(immutable, 423, 'E5');
  matchOutput(immutable.body, receiverOutput('departure-revision-2.txt'));

  // Step 8: the list has every revision. The read of one entry gives the latest revision.
  const list = await receiver.get(`/journals/entries?journalId=${journalId}`);
  assert.equal(list.status, 200, list.body);
  assert.deepEqual(JSON.parse(list.body), {
    items: [
      readDocsJson('examples/entry/departure/fishing-trip.json'),
      readDocsJson('examples/entry/fishing-activity/fishing-trip.json'),
      readDocsJson('examples/entry/end-of-fishing/fishing-trip.json'),
      readDocsJson('examples/entry/arrival/fishing-trip.json'),
      readDocsJson('examples/entry/fishing-activity/fishing-trip-revision-2.json'),
    ],
    limit: 10,
    skip: 0,
    total: 5,
  });
  assert.ok(!list.body.includes('NLHAR'), list.body);
  matchOutput(list.body, receiverOutput('list.txt'));
  const latest = await receiver.get(`/journals/entries/${fishingActivityId}`);
  assert.equal(latest.status, 200, latest.body);
  assert.deepEqual(JSON.parse(latest.body), readDocsJson('examples/entry/fishing-activity/fishing-trip-revision-2.json'));
  matchOutput(latest.body, receiverOutput('latest.txt'));

  // Step 9: the inventory and the position of lesson 2, and the position again.
  for (const name of ['equipment-inventory', 'position']) {
    const answer = await receiver.send(`measurements/${name}.json`);
    assertStored(answer);
    matchOutput(answer.body, receiverOutput('stored.txt'));
  }
  const positionAgain = await receiver.send('measurements/position.json');
  assertRefused(positionAgain, 400, 'E3');
  matchOutput(positionAgain.body, receiverOutput('position-again.txt'));

  // Step 10: archive the position, and read it again.
  const archive = await receiver.delete(`/journals/entries/${positionId}`);
  assert.equal(archive.status, 200, archive.body);
  assert.deepEqual(Object.keys(JSON.parse(archive.body)), ['code', 'message']);
  assert.equal(JSON.parse(archive.body).code, 200);
  matchOutput(archive.body, receiverOutput('archive.txt'));
  const archived = await receiver.get(`/journals/entries/${positionId}`);
  assertRefused(archived, 410, undefined);
  matchOutput(archived.body, receiverOutput('archived.txt'));
});

test('lesson 5: a body that is not a JSON object answers 422 with rule V1', async (t) => {
  const receiver = await startReceiver(t);

  for (const body of ['not json', '{"journal_id":', '[]', '[{"entry_type":"departure"}]', 'null', '"departure"', '42', 'true', '']) {
    const answer = await receiver.post(body);
    assert.equal(answer.status, 422, `${JSON.stringify(body)}: ${answer.body}`);
    const parsed = JSON.parse(answer.body);
    assert.equal(parsed.code, 422);
    assert.deepEqual(parsed.error, { rule: 'V1' });
  }

  // The receiver still runs and accepts an entry.
  assertStored(await receiver.send('trip/departure.json'));
});

test('lesson 5: an unknown entry type answers 422 with rule V1, before the journal is checked', async (t) => {
  const receiver = await startReceiver(t);
  const otherJournal = '00000000-0000-4000-8000-000000000000';

  for (const changes of [{ entry_type: 'depart' }, { entry_type: 'constructor' }, { entry_type: 'depart', journal_id: otherJournal }]) {
    const body = assertRefused(await sendChanged(receiver, 'trip/departure.json', changes), 422, 'V1');
    assert.deepEqual(body.error, { rule: 'V1' });
  }
  // Without journal_id, the entry is not valid for the schema.
  const noJournal = assertRefused(await sendChanged(receiver, 'trip/departure.json', { journal_id: undefined }), 422, 'V1');
  assert.deepEqual((noJournal.error?.issues as { params: unknown }[]).map((issue) => issue.params), [{ missingProperty: 'journal_id' }]);

  const list = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body);
  assert.deepEqual(list.items, []);
});

test('lesson 5: an unknown journal answers 404 with rule J1', async (t) => {
  const receiver = await startReceiver(t);
  const otherJournal = '00000000-0000-4000-8000-000000000000';

  const body = assertRefused(await sendChanged(receiver, 'trip/departure.json', { journal_id: otherJournal }), 404, 'J1');
  assert.deepEqual(body.error, { rule: 'J1' });
  const list = await receiver.get(`/journals/entries?journalId=${otherJournal}`);
  assert.equal(list.status, 404, list.body);
  assert.equal(JSON.parse(list.body).code, 404);
});

test('lesson 5: a second upload of a stored entry answers 400 with rule E3, also for an immutable entry and with another offset', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await receiver.send('trip/departure.json'));
  assertStored(await receiver.send('trip/fishing-activity.json'));

  // The departure is immutable. A second upload is still a duplicate (E3), not E5.
  assertRefused(await receiver.send('trip/departure.json'), 400, 'E3');
  // 06:00+02:00 is the same instant as 04:00Z.
  assertRefused(await sendChanged(receiver, 'trip/departure.json', { revision: '2021-03-08T06:00:00+02:00' }), 400, 'E3');
  assertRefused(await receiver.send('trip/fishing-activity.json'), 400, 'E3');
  // The same revision with another payload is also a duplicate.
  assertRefused(await sendChanged(receiver, 'trip/fishing-activity.json', { remarks: 'changed' }), 400, 'E3');

  assert.equal(JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body).total, 2);
});

test('lesson 5: an older revision answers 400 with rule E4', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await receiver.send('trip/fishing-activity.json'));
  assertStored(await receiver.send('trip/fishing-activity-revision-2.json'));

  // 12:00Z is after the first revision (11:30Z), but before the second (15:00Z).
  assertRefused(await sendChanged(receiver, 'trip/fishing-activity.json', { revision: '2021-03-08T12:00:00Z' }), 400, 'E4');

  const latest = JSON.parse((await receiver.get(`/journals/entries/${fishingActivityId}`)).body);
  assert.equal(latest.revision, '2021-03-08T15:00:00Z');
});

test('lesson 5: the measurements of lesson 2, a repeated upload, and a copy with immutable false', async (t) => {
  const receiver = await startReceiver(t);

  assertStored(await receiver.send('measurements/equipment-inventory.json'));
  assertStored(await receiver.send('measurements/position.json'));
  assertRefused(await receiver.send('measurements/position.json'), 400, 'E3');
  // A new measurement with immutable false. E5: a position is always immutable.
  const mutable = { entry_id: '9d3c1b7a-4e2f-4a6b-8c5d-0e1f2a3b4c5d', immutable: false };
  assertRefused(await sendChanged(receiver, 'measurements/position.json', mutable), 423, 'E5');
  // A second inventory with another entry_id. E6: one equipment-inventory for each journal.
  const second = { entry_id: '7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918', revision: '2021-03-09T03:30:00Z' };
  assertRefused(await sendChanged(receiver, 'measurements/equipment-inventory.json', second), 409, 'E6');

  const list = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body);
  assert.deepEqual(list.items.map((item: { entry_id: string }) => item.entry_id), [inventoryId, positionId]);
});

test('lesson 5: the list pages with limit and skip, and refuses a page value that is not a whole number of 0 or more', async (t) => {
  const receiver = await startReceiver(t);
  for (const name of ['departure', 'fishing-activity', 'end-of-fishing', 'arrival', 'fishing-activity-revision-2']) {
    assertStored(await receiver.send(`trip/${name}.json`));
  }
  const list = async (query: string): Promise<Answer> => receiver.get(`/journals/entries?journalId=${journalId}${query}`);

  const page = await list('&limit=2&skip=1');
  assert.equal(page.status, 200, page.body);
  const parsed = JSON.parse(page.body);
  assert.deepEqual(parsed.items.map((item: { entry_type: string }) => item.entry_type), ['fishing-activity', 'end-of-fishing']);
  assert.deepEqual([parsed.limit, parsed.skip, parsed.total], [2, 1, 5]);

  // A skip past the end gives no items and the right total.
  for (const skip of ['5', '99']) {
    const past = await list(`&skip=${skip}`);
    assert.equal(past.status, 200, past.body);
    assert.deepEqual(JSON.parse(past.body), { items: [], limit: 10, skip: Number(skip), total: 5 });
  }
  const empty = JSON.parse((await list('&limit=0')).body);
  assert.deepEqual([empty.items, empty.total], [[], 5]);

  for (const query of ['&limit=abc', '&limit=-1', '&skip=1.5', '&limit=', '&skip=1e3', '&limit=+2', '&limit=1234567890', `&skip=${'9'.repeat(400)}`]) {
    const bad = await list(query);
    assertRefused(bad, 400, undefined);
  }
  // journalId is required.
  assertRefused(await receiver.get('/journals/entries'), 400, undefined);
});

test('lesson 5: archive an entry, read it, archive it again, and list it with includeArchived', async (t) => {
  const receiver = await startReceiver(t);
  for (const name of ['departure', 'fishing-activity', 'fishing-activity-revision-2']) assertStored(await receiver.send(`trip/${name}.json`));

  const archive = await receiver.delete(`/journals/entries/${fishingActivityId}`);
  assert.equal(archive.status, 200, archive.body);
  assert.equal(JSON.parse(archive.body).code, 200);
  assertRefused(await receiver.get(`/journals/entries/${fishingActivityId}`), 410, undefined);
  // E7: the archiving of an archived entry is rejected.
  assertRefused(await receiver.delete(`/journals/entries/${fishingActivityId}`), 410, 'E7');
  const unknownId = '00000000-0000-4000-8000-000000000000';
  assertRefused(await receiver.delete(`/journals/entries/${unknownId}`), 404, undefined);
  assertRefused(await receiver.get(`/journals/entries/${unknownId}`), 404, undefined);

  const without = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body);
  assert.deepEqual(without.items.map((item: { entry_id: string }) => item.entry_id), [departureId]);
  assert.equal(without.total, 1);
  const withArchived = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}&includeArchived=true`)).body);
  assert.deepEqual(withArchived.items.map((item: { revision: string }) => item.revision), [
    '2021-03-08T04:00:00Z',
    '2021-03-08T11:30:00Z',
    '2021-03-08T15:00:00Z',
  ]);
  assert.equal(withArchived.total, 3);
});

test('lesson 5: a new revision of an archived entry is stored and stays archived, and E6 still counts the archived entry', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await receiver.send('measurements/equipment-inventory.json'));
  assert.equal((await receiver.delete(`/journals/entries/${inventoryId}`)).status, 200);

  assertStored(await sendChanged(receiver, 'measurements/equipment-inventory.json', { revision: '2021-03-09T03:30:00Z' }));
  assertRefused(await receiver.get(`/journals/entries/${inventoryId}`), 410, undefined);
  const second = { entry_id: '7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918', revision: '2021-03-10T03:30:00Z' };
  assertRefused(await sendChanged(receiver, 'measurements/equipment-inventory.json', second), 409, 'E6');

  const withArchived = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}&includeArchived=true`)).body);
  assert.equal(withArchived.total, 2);
});

/** The first IPv4 address of this machine that is not a loopback address. */
function networkAddress(): string | undefined {
  const addresses = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  return addresses.find((address) => address.family === 'IPv4' && !address.internal)?.address;
}

/** True if a TCP connection to the host and the port opens within two seconds. */
function connects(host: string, port: number): Promise<boolean> {
  return new Promise((resolveConnect) => {
    const socket = connect({ host, port });
    const finish = (opened: boolean): void => {
      clearTimeout(timer);
      socket.destroy();
      resolveConnect(opened);
    };
    const timer = setTimeout(() => finish(false), 2000);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

test('lesson 5: the receiver listens on localhost only', async (t) => {
  const address = networkAddress();
  if (address === undefined) {
    t.skip('This machine has no network address other than loopback.');
    return;
  }
  const receiver = await startReceiver(t);
  const port = Number(new URL(receiver.url).port);

  assert.equal(await connects(address, port), false, `The receiver answers on ${address}:${port}.`);
  assertStored(await receiver.send('trip/departure.json'));
});

/** Sends a request with a raw request target, which fetch does not allow. */
function rawRequest(url: string, method: string, path: string): Promise<Answer> {
  return new Promise((resolveRequest, rejectRequest) => {
    const request = httpRequest(url, { method, path }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => {
        body += chunk;
      });
      response.on('end', () => resolveRequest({ status: response.statusCode ?? -1, body }));
    });
    request.on('error', rejectRequest);
    request.end();
  });
}

test('lesson 5: refuses a revision time that the program cannot read with 422 and no rule', async (t) => {
  const receiver = await startReceiver(t);

  // The first text has an offset that Date.parse cannot read. The second text has no offset.
  for (const revision of ['2021-03-08T17:00:00+02', '2021-03-08T17:00:00+02', '2021-03-08T11:30:00']) {
    const body = assertRefused(await sendChanged(receiver, 'trip/fishing-activity.json', { revision }), 422, undefined);
    assert.deepEqual(body.error, { reason: 'unreadable-revision' }, revision);
  }
  const list = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body);
  assert.deepEqual(list.items, []);
});

test('lesson 5: refuses an entry_id of another journal with 422 and no rule', async (t) => {
  const otherJournalId = 'b7e2d1f0-3c4a-4b5d-8e6f-7a8b9c0d1e2f';
  const receiver = await startReceiver(t, {
    journals: { 'journal.json': 'examples/core/journal/minimal.json', 'trip.json': 'public/conformance/journals/trip.json' },
  });
  assertStored(await receiver.send('trip/fishing-activity.json'));

  const other = await sendChanged(receiver, 'trip/fishing-activity-revision-2.json', { journal_id: otherJournalId });
  const body = assertRefused(other, 422, undefined);
  assert.deepEqual(body.error, { reason: 'other-journal' });

  const otherList = JSON.parse((await receiver.get(`/journals/entries?journalId=${otherJournalId}`)).body);
  assert.deepEqual([otherList.items, otherList.total], [[], 0]);
  const latest = JSON.parse((await receiver.get(`/journals/entries/${fishingActivityId}`)).body);
  assert.equal(latest.journal_id, journalId);
});

test('lesson 5: answers 404 for a wrong route and a wrong method, and 400 for a malformed target', async (t) => {
  const receiver = await startReceiver(t);

  for (const [method, path] of [['GET', '/entries'], ['POST', '/entries'], ['PUT', '/journals/entries'], ['PATCH', `/journals/entries/${departureId}`], ['GET', `/journals/entries/${departureId}/revisions`], ['GET', '/journals']]) {
    const answer = await rawRequest(receiver.url, method ?? '', path ?? '');
    assert.equal(answer.status, 404, `${method} ${path}: ${answer.body}`);
    assert.deepEqual(Object.keys(JSON.parse(answer.body)), ['code', 'message']);
  }

  const malformed = await rawRequest(receiver.url, 'GET', '//[');
  assert.equal(malformed.status, 400, malformed.body);
  assert.deepEqual(Object.keys(JSON.parse(malformed.body)), ['code', 'message']);

  // The receiver still runs.
  assertStored(await receiver.send('trip/departure.json'));
});

test('lesson 5: the store of the receiver keeps each refusal with its reason', async (t) => {
  const folder = receiverFolder();
  t.after(() => folder.dispose());
  const port = await receiverPort(false);
  // The probe records the store of the server through EntryStore.prototype.reject.
  // It sends a schema refusal, an accepted entry, and a store refusal, then prints rejected().
  folder.write('probe.ts', [
    `process.env.PORT = '${port}';`,
    "const { EntryStore } = await import('./store.ts');",
    'let serverStore;',
    'const reject = EntryStore.prototype.reject;',
    'EntryStore.prototype.reject = function (...args) {',
    '  serverStore = this;',
    '  return reject.apply(this, args);',
    '};',
    "await import('./server.ts');",
    "const { readFileSync } = await import('node:fs');",
    'const send = async (file) => {',
    '  for (let attempt = 0; ; attempt += 1) {',
    '    try {',
    `      return await fetch('http://localhost:${port}/journals/entries', { method: 'POST', body: readFileSync(file, 'utf8') });`,
    '    } catch (error) {',
    '      if (attempt > 50) throw error;',
    '      await new Promise((resolveWait) => setTimeout(resolveWait, 20));',
    '    }',
    '  }',
    '};',
    "await send('refused/arrival-without-port.json');",
    "await send('trip/departure.json');",
    "await send('trip/departure-revision-2.json');",
    'console.log(JSON.stringify(serverStore.rejected()));',
    'process.exit(0);',
    '',
  ].join('\n'));

  const run = folder.run('probe.ts');

  assert.equal(run.status, 0, run.stderr);
  const lines = run.stdout.trimEnd().split('\n');
  const rejected = JSON.parse(lines[lines.length - 1] ?? '') as { entry: { entry_type: string }; reason: string; errors: unknown[] }[];
  assert.equal(rejected.length, 2, run.stdout);
  assert.equal(rejected[0]?.reason, 'V1');
  assert.equal(rejected[0]?.entry.entry_type, 'arrival');
  assert.equal(rejected[0]?.errors.length, 1);
  assert.deepEqual(Object.keys(rejected[0]?.errors[0] as object), ['path', 'message', 'params']);
  assert.equal(rejected[1]?.reason, 'E5');
  assert.equal(rejected[1]?.entry.entry_type, 'departure');
  assert.deepEqual(rejected[1]?.errors, []);
});

/** Starts the receiver in a folder, and expects it to stop. Returns the error message of the start. */
async function failedStart(t: TestContext, prepare?: (folder: ReaderFolder) => void): Promise<string> {
  const folder = receiverFolder({});
  t.after(() => folder.dispose());
  prepare?.(folder);
  const port = await receiverPort(false);
  let message = '';
  await assert.rejects(folder.start('server.ts', { PORT: String(port) }), (error: Error) => {
    message = error.message;
    return true;
  });
  assert.ok(message.includes('stopped with status 1'), message);
  return message;
}

test('lesson 5: the receiver stops at the start without a journals folder', async (t) => {
  const message = await failedStart(t);
  assert.match(message, /The folder \S*\/journals does not exist\./);
});

test('lesson 5: the receiver stops at the start with an empty journals folder', async (t) => {
  const message = await failedStart(t, (folder) => mkdirSync(join(folder.dir, 'journals')));
  assert.match(message, /The folder \S*\/journals has no \.json file\./);
});

test('lesson 5: the receiver stops at the start with a file that is not a journal', async (t) => {
  for (const content of ['{ "vessel": { "name": "SeaDragon" } }', '{ "journal_id": 42 }', 'not json', '[]']) {
    const message = await failedStart(t, (folder) => {
      folder.put('journals/journal.json', 'examples/core/journal/minimal.json');
      folder.write('journals/notes.json', content);
    });
    assert.match(message, /\S*\/journals\/notes\.json is not a valid journal\./, content);
  }
});

/** The reader's folder for the guide about vessel data. */
function mapVesselFolder(): ReaderFolder {
  const folder = makeReaderFolder();
  putReaderFiles(folder, vesselGuideFiles, ['to-journal.ts', 'vessel-record.json']);
  return folder;
}

/** Splits the output of the mapping sample into the journal and the last line. */
function mappedJournal(stdout: string): { journal: { vessel: Record<string, unknown> }; last: string } {
  const end = stdout.lastIndexOf('\n}') + 2;
  return {
    journal: JSON.parse(stdout.slice(0, end)) as { vessel: Record<string, unknown> },
    last: stdout.slice(end).trim(),
  };
}

test('how-to: the mapped journal is valid and has no null', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());

  const result = folder.run('to-journal.ts');

  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.stdout.includes('null'), result.stdout);
  assert.equal(mappedJournal(result.stdout).last, 'The journal is valid.');
  matchOutput(result.stdout, 'samples/map-vessel-data/output/journal.txt');
});

test('how-to: a number in text becomes a number, a date-time becomes a date', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());

  const { journal } = mappedJournal(folder.run('to-journal.ts').stdout);

  assert.equal(journal.vessel.gross_tonnage, 402);
  assert.equal(journal.vessel.full_length, 31.5);
  assert.match(String(journal.vessel.registration_date), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(journal.vessel.registration_date, '2012-05-14');
});

test('how-to: an unknown field of the record is not in the journal', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());

  const result = folder.run('to-journal.ts');
  const { journal } = mappedJournal(result.stdout);

  assert.ok(!('costCentre' in journal.vessel));
  assert.ok(!('call_sign' in journal.vessel));
  assert.deepEqual(Object.keys(journal.vessel).sort(), ['flag_state', 'full_length', 'gross_tonnage', 'hull_number', 'name', 'registration_date']);
});

test('how-to: toJournal leaves out an empty text and a text with only spaces', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());
  folder.write('probe.ts', [
    "import { toJournal } from './to-journal.ts';",
    "const journal = toJournal({ vesselName: 'A', flag: 'NLD', hullNo: 'Q-1', callSign: '', grossTonnage: '  ', lengthOverAll: ' ' }, 'id');",
    'console.log(JSON.stringify(journal));',
    '',
  ].join('\n'));

  const run = folder.run('probe.ts');

  assert.equal(run.status, 0, run.stderr);
  const lines = run.stdout.trimEnd().split('\n');
  assert.deepEqual(JSON.parse(lines[lines.length - 1] ?? ''), {
    journal_id: 'id',
    vessel: { name: 'A', flag_state: 'NLD', hull_number: 'Q-1' },
  });
});

test('how-to: a text that is not a number stays in the journal and the validation reports it', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());
  const record = JSON.parse(readFileSync(resolve(import.meta.dirname, 'map-vessel-data/vessel-record.json'), 'utf8')) as Record<string, unknown>;
  record.grossTonnage = '4O2';
  folder.write('vessel-record.json', JSON.stringify(record));

  const result = folder.run('to-journal.ts');

  assert.equal(result.status, 0, result.stderr);
  const { journal, last } = mappedJournal(result.stdout);
  assert.equal(journal.vessel.gross_tonnage, '4O2');
  assert.ok(!result.stdout.includes('The journal is valid.'), result.stdout);
  assert.ok(last.includes('number'), last);
  assert.equal(last.split('\n').length, 1, last);
});

test('how-to: a record without a required property gives an error that names it', (t) => {
  const folder = mapVesselFolder();
  t.after(() => folder.dispose());
  const record = JSON.parse(readFileSync(resolve(import.meta.dirname, 'map-vessel-data/vessel-record.json'), 'utf8')) as Record<string, unknown>;
  record.vesselName = null;
  folder.write('vessel-record.json', JSON.stringify(record));

  const result = folder.run('to-journal.ts');

  assert.equal(result.status, 0, result.stderr);
  const { journal, last } = mappedJournal(result.stdout);
  assert.ok(!('name' in journal.vessel));
  assert.ok(!result.stdout.includes('The journal is valid.'), result.stdout);
  assert.ok(last.includes('name'), last);
});

// The guides about the journal API. They use the receiver of lesson 5 and the files of the lessons.

/** The path of an output file of a guide, below docs/. */
function guideOutput(guide: string, name: string): string {
  return `samples/${guide}/output/${name}`;
}

// The guide "Create the equipment inventory".

const inventoryGuide = 'create-the-equipment-inventory';
const inventoryPage = 'how-to/create-the-equipment-inventory.mdx';
const inventoryExample = 'examples/entry/equipment-inventory/gnss-and-engine.json';
const inventoryRevision2Example = 'examples/entry/equipment-inventory/gnss-and-engine-revision-2.json';
const inventoryRevision2 = 'equipment-inventory-revision-2.json';
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface InventoryDevice { device_id: string; name: string; [key: string]: unknown }
interface InventoryEquipment { equipment_id: string; name: string; devices: InventoryDevice[]; [key: string]: unknown }

/** The equipment of an inventory document. */
function equipmentOf(inventory: Record<string, unknown>): InventoryEquipment[] {
  return inventory.equipment as InventoryEquipment[];
}

/** The reader's folder with the two inventory files and the file of the guide. */
function inventoryFolder(t: TestContext): ReaderFolder {
  const folder = makeReaderFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['measurements/equipment-inventory.json', inventoryRevision2, 'validate-inventory.ts']);
  return folder;
}

test('how-to: create the equipment inventory: the requests of the page, in page order', async (t) => {
  const receiver = await startReceiver(t);

  // Step 5.
  const stored = await receiver.send('measurements/equipment-inventory.json');
  assertStored(stored);
  matchOutput(stored.body, guideOutput(inventoryGuide, 'stored.txt'));

  // The read of the entry gives the document, with each device_id.
  const first = await receiver.get(`/journals/entries/${inventoryId}`);
  assert.equal(first.status, 200, first.body);
  assert.deepEqual(JSON.parse(first.body), readDocsJson(inventoryExample));

  // The receiver does not have the parameter entryType: its list gives the entries of all types.
  assertStored(await receiver.send('measurements/position.json'));
  const filtered = await receiver.get(`/journals/entries?journalId=${journalId}&entryType=equipment-inventory`);
  assert.equal(filtered.status, 200, filtered.body);
  const types = (JSON.parse(filtered.body) as { items: { entry_type: string }[] }).items.map((item) => item.entry_type);
  assert.deepEqual(types.sort(), ['device-measurement', 'equipment-inventory']);

  // Change the inventory: the second revision has the same answer as step 5.
  const revision2 = await receiver.send(inventoryRevision2);
  assertStored(revision2);
  assert.equal(revision2.body, stored.body);
  const latest = await receiver.get(`/journals/entries/${inventoryId}`);
  assert.deepEqual(JSON.parse(latest.body), readDocsJson(inventoryRevision2Example));
  // The list gives every revision as a separate item (Q2).
  const list = await receiver.get(`/journals/entries?journalId=${journalId}`);
  const items = (JSON.parse(list.body) as { items: { entry_id: string; revision: string }[] }).items;
  assert.deepEqual(items.filter((item) => item.entry_id === inventoryId).map((item) => item.revision), ['2021-03-08T03:30:00Z', '2021-03-15T10:00:00Z']);

  // A second inventory: another entry_id in the same journal (E6).
  const second = await sendChanged(receiver, inventoryRevision2, { entry_id: '7b6c1e8a-3d7a-4f2b-9a9e-8c4d1f7a3b07', revision: '2021-03-16T09:00:00Z' });
  assertRefused(second, 409, 'E6');
  matchOutput(second.body, guideOutput(inventoryGuide, 'second.txt'));
  // The journal still has the second revision of the first inventory.
  assert.deepEqual(JSON.parse((await receiver.get(`/journals/entries/${inventoryId}`)).body), readDocsJson(inventoryRevision2Example));
});

test('how-to: create the equipment inventory: an inventory with immutable true accepts no equipment change', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await sendChanged(receiver, 'measurements/equipment-inventory.json', { immutable: true }));

  // A later revision of the immutable entry (E5), and an inventory with another entry_id (E6).
  assertRefused(await receiver.send(inventoryRevision2), 423, 'E5');
  assertRefused(await sendChanged(receiver, inventoryRevision2, { entry_id: '7b6c1e8a-3d7a-4f2b-9a9e-8c4d1f7a3b07' }), 409, 'E6');
});

test('how-to: create the equipment inventory: the receiver stores a measurement before the inventory, and of a device that the inventory does not list, with an empty warning', async (t) => {
  const receiver = await startReceiver(t);

  // The journal has no inventory. assertStored also compares the warning array.
  assertStored(await receiver.send('measurements/position.json'));
  assertStored(await receiver.send('measurements/equipment-inventory.json'));
  // The weighing sensor is a device of the second revision only.
  const sensor = equipmentOf(readDocsJson(inventoryRevision2Example))[2]?.devices[0]?.device_id;
  assert.ok(sensor !== undefined && !JSON.stringify(readDocsJson(inventoryExample)).includes(sensor));
  const next = { entry_id: '3f8e2a6c-5b1d-4c7e-9a0f-1d2e3c4b5a69', device_id: sensor, entry_datetime: '2021-03-08T09:20:00Z', revision: '2021-03-08T09:20:00Z' };
  assertStored(await sendChanged(receiver, 'measurements/position.json', next));
});

test('how-to: create the equipment inventory: validate-inventory.ts prints that the inventory is valid, and each device with its device_id', (t) => {
  const folder = inventoryFolder(t);

  const result = folder.run('validate-inventory.ts');
  // The file finds the inventory also from another working directory.
  const elsewhere = folder.run('validate-inventory.ts', { cwd: tmpdir() });

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.equal(lines[0], 'The inventory is valid.');
  const equipment = equipmentOf(readDocsJson(inventoryExample));
  const devices = equipment.flatMap((item) => item.devices);
  assert.equal(lines.length, 1 + equipment.length + devices.length, result.stdout);
  for (const device of devices) assert.ok(lines.some((line) => line.includes(device.device_id) && line.includes(device.name)), device.name);
  assert.equal(elsewhere.stdout, result.stdout, elsewhere.stderr);
  matchOutput(result.stdout, guideOutput(inventoryGuide, 'valid.txt'));
});

test('how-to: create the equipment inventory: with a path, validate-inventory.ts prints the devices of the scale after the devices of the first revision', (t) => {
  const folder = inventoryFolder(t);

  const first = folder.run('validate-inventory.ts');
  const result = folder.run('validate-inventory.ts', { args: [inventoryRevision2] });

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.startsWith(first.stdout), result.stdout);
  const scale = equipmentOf(readDocsJson(inventoryRevision2Example))[2];
  assert.equal(scale?.name, 'Fish hold scale');
  const added = result.stdout.slice(first.stdout.length).trimEnd().split('\n');
  assert.equal(added.length, 3, result.stdout);
  for (const device of scale.devices) assert.ok(added.some((line) => line.includes(device.device_id)), device.name);
  matchOutput(result.stdout, guideOutput(inventoryGuide, 'revision-2.txt'));
});

test('how-to: create the equipment inventory: an identifier that occurs two times is valid for the schema, and validate-inventory.ts names it', (t) => {
  const folder = inventoryFolder(t);
  const inventory = readReaderJson(folder, 'measurements/equipment-inventory.json');
  const [gnss, engine] = equipmentOf(inventory);
  assert.ok(gnss?.devices[0] !== undefined && engine?.devices[1] !== undefined);
  // A copy of a device: the fuel econometer gets the device_id of the GNSS receiver.
  engine.devices[1].device_id = gnss.devices[0].device_id;
  folder.write('copy.json', JSON.stringify(inventory));

  const result = folder.run('validate-inventory.ts', { args: ['copy.json'] });

  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.trimEnd().split('\n');
  assert.equal(lines[0], 'The inventory is valid.');
  assert.equal(lines[1], `The identifier ${gnss.devices[0].device_id} occurs 2 times.`);
  // The valid inventory of the guide gets no such line.
  assert.ok(!folder.run('validate-inventory.ts').stdout.includes('occurs'));
});

test('how-to: create the equipment inventory: equipment with one device, and a device with a field for its state, are not valid for the schema', (t) => {
  const folder = inventoryFolder(t);
  const oneDevice = readReaderJson(folder, 'measurements/equipment-inventory.json');
  equipmentOf(oneDevice)[0]?.devices.pop();
  folder.write('one-device.json', JSON.stringify(oneDevice));
  const withStatus = readReaderJson(folder, 'measurements/equipment-inventory.json');
  const device = equipmentOf(withStatus)[0]?.devices[0];
  assert.ok(device !== undefined);
  device.status = 'replaced';
  folder.write('with-status.json', JSON.stringify(withStatus));

  const few = folder.run('validate-inventory.ts', { args: ['one-device.json'] });
  const extra = folder.run('validate-inventory.ts', { args: ['with-status.json'] });

  assert.ok(!few.stdout.includes('The inventory is valid.'), few.stdout);
  assert.match(few.stdout, /NOT have fewer than 2 items/);
  assert.ok(!extra.stdout.includes('The inventory is valid.'), extra.stdout);
  assert.match(extra.stdout, /additionalProperty: 'status'/);
});

test('how-to: create the equipment inventory: the ts code block of step 2 runs', (t) => {
  const folder = makeReaderFolder();
  t.after(() => folder.dispose());
  const blocks = tsBlocks(readPage(inventoryPage));
  assert.equal(blocks.length, 1, 'The guide has another number of ts code blocks.');
  folder.write('step-2.ts', `${blocks[0]}\nconsole.log(equipmentId, deviceId);\n`);

  const result = folder.run('step-2.ts');

  assert.equal(result.status, 0, result.stderr);
  const [equipmentId = '', deviceId = ''] = result.stdout.trim().split(' ');
  assert.match(equipmentId, uuidV4);
  assert.match(deviceId, uuidV4);
  assert.notEqual(equipmentId, deviceId);
});

test('how-to: the field tables of the inventory guide agree with the Equipment and Device schemas', () => {
  const schemaDir = resolve(import.meta.dirname, '..', '..', 'src', 'schema');
  const readSchema = (path: string) => JSON.parse(readFileSync(join(schemaDir, path), 'utf8')) as { properties: Record<string, { minItems?: number }>; required: string[]; enum: string[]; additionalProperties: boolean };
  const text = readPage(inventoryPage).text;
  // A table is a run of lines that start with "|". The two field tables have the columns Field, Required, Values.
  const tables = (text.match(/(?:^ *\|.*\n)+/gm) ?? []).filter((table) => /^ *\| Field \| Required \| Values \|/.test(table));
  assert.equal(tables.length, 2, 'The guide has another number of field tables.');

  for (const [index, name] of ['equipment', 'device'].entries()) {
    const schema = readSchema(`core/equipment/${name}.json`);
    const codes = readSchema(`enum/${name}-type.json`).enum;
    const rows = [...(tables[index] ?? '').matchAll(/^ *\| `(\w+)` \| (yes|no) \| (.*) \|$/gm)];

    // The page says that the schema accepts no other field, so the table has every property.
    assert.deepEqual(rows.map((row) => row[1]).sort(), Object.keys(schema.properties).sort());
    assert.equal(schema.additionalProperties, false);
    for (const [, field = '', required, values = ''] of rows) {
      assert.equal(required === 'yes', schema.required.includes(field), `The column "Required" of ${field} of the ${name} is wrong.`);
      if (field !== 'type') continue;
      const named = [...values.matchAll(/`([A-Z0-9_]+)`/g)].map((match) => match[1] ?? '');
      assert.ok(named.length > 0, `The row "type" of the ${name} names no code.`);
      for (const code of named) assert.ok(codes.includes(code), `${code} is not a code of the ${name} type.`);
    }
  }
  // "at least two" devices, and "at least one piece of equipment".
  assert.equal(readSchema('core/equipment/equipment.json').properties.devices?.minItems, 2);
  assert.equal(readSchema('entry/equipment-inventory.json').properties.equipment?.minItems, 1);
});

test('how-to: create the equipment inventory: the identifiers on the page are those of the examples', () => {
  const text = readPage(inventoryPage).text;
  const inventory = readDocsJson(inventoryExample);
  const position = readDocsJson('examples/entry/device-measurement/position.json');

  assert.equal(inventory.entry_id, inventoryId);
  assert.ok(text.includes(`http://localhost:3000/journals/entries/${inventoryId}\n`));
  assert.ok(text.includes(`journalId=${journalId}&entryType=equipment-inventory`));
  // Step 6: the position names the GNSS receiver of the inventory.
  const receiverDevice = equipmentOf(inventory).flatMap((item) => item.devices).find((device) => device.device_id === position.device_id);
  assert.equal(receiverDevice?.name, 'GNSS receiver');
  assert.ok(text.includes(`\`${String(position.device_id)}\`, which is the GNSS receiver`));
  // The second revision keeps the entry, and each identifier of the first revision.
  const revision2 = readDocsJson(inventoryRevision2Example);
  for (const key of ['journal_id', 'entry_id', 'entry_type']) assert.equal(revision2[key], inventory[key]);
  assert.deepEqual(equipmentOf(revision2).slice(0, 2), equipmentOf(inventory));
  assert.ok(Date.parse(String(revision2.revision)) > Date.parse(String(inventory.revision)));
});

test('how-to: log a GPS position: the requests of the page, in page order', async (t) => {
  const receiver = await startReceiver(t);

  const stored = await receiver.send('measurements/position.json');
  assertStored(stored);
  matchOutput(stored.body, guideOutput('log-a-gps-position', 'stored.txt'));

  // The same file again: the receiver holds this entry_id with this revision (E3).
  const again = await receiver.send('measurements/position.json');
  assertRefused(again, 400, 'E3');
  matchOutput(again.body, guideOutput('log-a-gps-position', 'again.txt'));
});

test('how-to: log a GPS position: a new measurement needs a new entry_id, and immutable false answers 423 with E5', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await receiver.send('measurements/position.json'));

  // A new measurement with a new entry_id and a new time. The device is not in an inventory: the rules do not check it.
  const next = { entry_id: '3f8e2a6c-5b1d-4c7e-9a0f-1d2e3c4b5a69', entry_datetime: '2021-03-08T09:20:00Z', revision: '2021-03-08T09:20:00Z' };
  assertStored(await sendChanged(receiver, 'measurements/position.json', next));
  // A new time with the same entry_id is a new revision of an immutable entry (E5).
  assertRefused(await sendChanged(receiver, 'measurements/position.json', { revision: '2021-03-08T09:25:00Z' }), 423, 'E5');
  // A measurement with immutable false (E5).
  const mutable = { entry_id: '4a9f3b7d-6c2e-4d8f-8b1a-2e3f4d5c6b7a', immutable: false };
  assertRefused(await sendChanged(receiver, 'measurements/position.json', mutable), 423, 'E5');
});

test('how-to: log a GPS position: validate-position.ts prints that the position is valid', (t) => {
  const folder = makeReaderFolder();
  t.after(() => folder.dispose());
  putReaderFiles(folder, lessonFiles, ['measurements/position.json', 'validate-position.ts']);

  const result = folder.run('validate-position.ts');
  // The file finds the position also from another working directory.
  const elsewhere = folder.run('validate-position.ts', { cwd: tmpdir() });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'The measurement is valid.\n');
  assert.equal(elsewhere.stdout, result.stdout, elsewhere.stderr);
  matchOutput(result.stdout, guideOutput('log-a-gps-position', 'valid.txt'));
});

test('how-to: log a GPS position: the ts code block of step 3 runs', (t) => {
  const folder = makeReaderFolder();
  t.after(() => folder.dispose());
  const blocks = tsBlocks(readPage('how-to/log-a-gps-position.mdx'));
  assert.equal(blocks.length, 1, 'The guide has another number of ts code blocks.');
  folder.write('step-3.ts', `${blocks[0]}\nconsole.log(entryId, now);\n`);

  const result = folder.run('step-3.ts');

  assert.equal(result.status, 0, result.stderr);
  const [entryId = '', now = ''] = result.stdout.trim().split(' ');
  assert.match(entryId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(now, /Z$/);
});

test('how-to: the field table of the position guide agrees with the Position schema', () => {
  const schemaPath = resolve(import.meta.dirname, '..', '..', 'src', 'schema', 'core', 'measurement', 'position.json');
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as { properties: Record<string, unknown>; required: string[] };
  const rows = [...readPage('how-to/log-a-gps-position.mdx').text.matchAll(/^ *\| `(\w+)` \| (yes|no) \|/gm)];

  assert.ok(rows.length > 2, `The guide has ${rows.length} field rows.`);
  for (const [, name = '', required] of rows) {
    assert.ok(name in schema.properties, `${name} is not a property of the Position schema.`);
    assert.equal(required === 'yes', schema.required.includes(name), `The column "Required" of ${name} is wrong.`);
  }
  for (const name of schema.required) assert.ok(rows.some((row) => row[1] === name), `The guide does not name the required field ${name}.`);
});

test('how-to: correct an entry: the requests of the page, in page order', async (t) => {
  const receiver = await startReceiver(t);
  // Before the guide: the four entries of lesson 3.
  for (const name of ['departure', 'fishing-activity', 'end-of-fishing', 'arrival']) assertStored(await receiver.send(`trip/${name}.json`));

  const revision2 = await receiver.send('trip/fishing-activity-revision-2.json');
  assertStored(revision2);
  matchOutput(revision2.body, guideOutput('correct-an-entry-guide', 'stored.txt'));

  // The read of one entry gives the latest revision (E2).
  const latest = await receiver.get(`/journals/entries/${fishingActivityId}`);
  assert.equal(latest.status, 200, latest.body);
  assert.deepEqual(JSON.parse(latest.body), readDocsJson('examples/entry/fishing-activity/fishing-trip-revision-2.json'));
  matchOutput(latest.body, guideOutput('correct-an-entry-guide', 'latest.txt'));

  // The list gives every revision (Q2): the fishing activity is in it two times.
  const list = await receiver.get(`/journals/entries?journalId=${journalId}`);
  assert.equal(list.status, 200, list.body);
  const items = (JSON.parse(list.body) as { items: { entry_id: string; revision: string }[] }).items;
  assert.deepEqual(items.filter((item) => item.entry_id === fishingActivityId).map((item) => item.revision), ['2021-03-08T11:30:00Z', '2021-03-08T15:00:00Z']);

  // The departure is immutable (E5).
  const immutable = await receiver.send('trip/departure-revision-2.json');
  assertRefused(immutable, 423, 'E5');
  matchOutput(immutable.body, guideOutput('correct-an-entry-guide', 'departure-revision-2.txt'));
});

test('how-to: correct an entry: the same revision again answers 400 with E3, also with other values, and an older revision answers 400 with E4', async (t) => {
  const receiver = await startReceiver(t);
  assertStored(await receiver.send('trip/fishing-activity.json'));
  assertStored(await receiver.send('trip/fishing-activity-revision-2.json'));

  assertRefused(await receiver.send('trip/fishing-activity-revision-2.json'), 400, 'E3');
  // Other values with a revision that the receiver holds: still a duplicate (E3).
  assertRefused(await sendChanged(receiver, 'trip/fishing-activity.json', { remarks: 'corrected' }), 400, 'E3');
  // A revision before the newest stored revision (E4).
  assertRefused(await sendChanged(receiver, 'trip/fishing-activity.json', { revision: '2021-03-08T14:00:00Z' }), 400, 'E4');

  const latest = JSON.parse((await receiver.get(`/journals/entries/${fishingActivityId}`)).body);
  assert.equal(latest.revision, '2021-03-08T15:00:00Z');
});

test('how-to: remove an entry: the requests of the page, in page order', async (t) => {
  const receiver = await startReceiver(t);
  // Before the guide: the position of the guide "Log a GPS position".
  assertStored(await receiver.send('measurements/position.json'));

  const archive = await receiver.delete(`/journals/entries/${positionId}`);
  assert.equal(archive.status, 200, archive.body);
  assert.deepEqual(JSON.parse(archive.body), { code: 200, message: 'The entry is archived.' });
  matchOutput(archive.body, guideOutput('remove-an-entry', 'archive.txt'));

  // The read of an archived entry differs from the read of an unknown entry (E7).
  const read = await receiver.get(`/journals/entries/${positionId}`);
  assertRefused(read, 410, undefined);
  matchOutput(read.body, guideOutput('remove-an-entry', 'archived.txt'));

  const list = await receiver.get(`/journals/entries?journalId=${journalId}`);
  assert.equal(list.status, 200, list.body);
  assert.deepEqual(JSON.parse(list.body), { items: [], limit: 10, skip: 0, total: 0 });
  matchOutput(list.body, guideOutput('remove-an-entry', 'list.txt'));

  const withArchived = await receiver.get(`/journals/entries?journalId=${journalId}&includeArchived=true`);
  assert.equal(withArchived.status, 200, withArchived.body);
  assert.deepEqual(JSON.parse(withArchived.body), { items: [readDocsJson('examples/entry/device-measurement/position.json')], limit: 10, skip: 0, total: 1 });
  matchOutput(withArchived.body, guideOutput('remove-an-entry', 'list-with-archived.txt'));

  // E7: the archiving of an archived entry is rejected.
  const again = await receiver.delete(`/journals/entries/${positionId}`);
  assertRefused(again, 410, 'E7');
  matchOutput(again.body, guideOutput('remove-an-entry', 'archive-again.txt'));
});

test('how-to: remove an entry: an unknown entry answers 404, and archiving covers every revision', async (t) => {
  const receiver = await startReceiver(t);
  const unknownId = '00000000-0000-4000-8000-000000000000';
  assertRefused(await receiver.delete(`/journals/entries/${unknownId}`), 404, undefined);
  assertRefused(await receiver.get(`/journals/entries/${unknownId}`), 404, undefined);

  for (const name of ['departure', 'fishing-activity', 'fishing-activity-revision-2']) assertStored(await receiver.send(`trip/${name}.json`));
  assert.equal((await receiver.delete(`/journals/entries/${fishingActivityId}`)).status, 200);
  const list = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}`)).body);
  assert.deepEqual(list.items.map((item: { entry_id: string }) => item.entry_id), [departureId]);
  const withArchived = JSON.parse((await receiver.get(`/journals/entries?journalId=${journalId}&includeArchived=true`)).body);
  assert.equal(withArchived.total, 3);
});

// The guides with code blocks in the page: the code blocks, joined in page order, make one file.
// The third value names the files of the lessons that the code reads.
const guidesWithCode: [string, string, string[]][] = [
  ['how-to/create-a-journal.mdx', 'The journal is valid.\n', []],
  ['how-to/validate-an-entry.mdx', 'The entry is valid.\n', []],
];
for (const [page, success, readerPaths] of guidesWithCode) {
  test(`how-to: the ts code blocks of ${page} run as one file`, (t) => {
    const folder = makeReaderFolder();
    t.after(() => folder.dispose());
    putReaderFiles(folder, lessonFiles, readerPaths);
    const blocks = tsBlocks(readPage(page));
    assert.ok(blocks.length > 1, `${page} has ${blocks.length} ts code blocks.`);
    folder.write('guide.ts', blocks.join('\n'));

    const result = folder.run('guide.ts');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, success);
  });
}

// The pages and the tests: these tests read the pages as text.

test('pages: each titled code block of a lesson is a file of the reader folder', () => {
  // The guides about the journal API work in the folder of the lessons, so they use its table.
  const groups = [
    { pages: [...readPages('tutorials'), readPage('how-to/create-the-equipment-inventory.mdx'), readPage('how-to/log-a-gps-position.mdx'), readPage('how-to/correct-an-entry.mdx')], table: lessonFiles },
    { pages: [readPage('how-to/map-vessel-data.mdx')], table: vesselGuideFiles },
  ];
  for (const { pages, table } of groups) {
    const titles = new Set<string>();
    for (const page of pages) {
      for (const block of codeBlocks(page)) {
        if (block.title === undefined) continue;
        titles.add(block.title);
        assert.equal(block.repoPaths.length, 1, `${page.path}: the block "${block.title}" joins several files.`);
        assert.equal(block.repoPaths[0], table[block.title], `${page.path}: the block "${block.title}" shows ${block.repoPaths[0]}.`);
      }
    }
    // Each file of the table is on a page.
    assert.deepEqual([...titles].sort(), Object.keys(table).sort());
  }
});

test('pages: each output file is on a page, and each output on a page is compared', () => {
  const outputDir = /^samples\/.+\/output\/[^/]+\.txt$/;
  const onPages = new Set(readPages().flatMap((page) => [...rawImports(page).values()]).filter((path) => outputDir.test(path)));
  const onDisk = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
    .map((name) => `samples/${name.split(sep).join('/')}`)
    .filter((path) => outputDir.test(path));

  assert.deepEqual([...onPages].sort(), onDisk.sort());
  // This test comes last in this file. The tests before it called matchOutput.
  const compared = new Set(matchedOutputs());
  for (const path of onPages) assert.ok(compared.has(path), `No test compares ${path}.`);
});

test('pages: the output files hold the Ajv messages of the peer range of ajv', (t) => {
  const rootPackage = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as { peerDependencies: { ajv: string } };
  const range = rootPackage.peerDependencies.ajv;
  if (!range.startsWith('^7')) {
    t.skip(`The peer range of ajv is ${range}. This test knows only the messages of Ajv 7.`);
    return;
  }
  // A reader gets Ajv 7, which says "should". Ajv 8 of this repository says "must".
  for (const path of ['samples/first-journal/output/missing-hull-number.txt', 'samples/build-a-receiver/output/arrival-without-port.txt']) {
    const text = readFileSync(resolve(import.meta.dirname, '..', path), 'utf8');
    assert.match(text, /\bshould\b/, path);
    assert.doesNotMatch(text, /\bmust\b/, path);
  }
});
