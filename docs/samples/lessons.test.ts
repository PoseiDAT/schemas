import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { connect, createServer } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { makeReaderFolder, matchedOutputs, matchOutput, normalize, recordMode } from './harness.ts';
import type { ReaderFolder } from './harness.ts';
import { codeBlocks, rawImports, readPage, readPages, tsBlocks } from './pages.ts';
import { lessonFiles, putReaderFiles, vesselGuideFiles } from './reader-files.ts';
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

test('store: a second revision replaces the first in latest()', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T04:00:00Z', false, { entry_type: 'departure' })), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T11:30:00Z', false, { weight: 320 })), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T15:00:00Z', false, { weight: 302 })), { stored: true });
  // An older revision is stored, but it is not the latest.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T12:00:00Z', false, { weight: 999 })), { stored: true });
  // 16:00+02:00 is 14:00Z. It is earlier than 15:00Z, but it sorts later as text.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T16:00:00+02:00', false, { weight: 998 })), { stored: true });

  const latest = store.latest(journalId);
  assert.deepEqual(latest.map((item) => item.entry_id), ['a', 'b']);
  assert.equal(latest[1]?.revision, '2021-03-08T15:00:00Z');
  assert.equal(latest[1]?.entry.weight, 302);
  assert.equal(latest[1]?.journal_id, journalId);
  assert.equal(latest[1]?.entry_type, 'fishing-activity');
  assert.equal(latest[1]?.immutable, false);
  assert.deepEqual(store.revisions('b').map((item) => item.revision), [
    '2021-03-08T11:30:00Z',
    '2021-03-08T12:00:00Z',
    '2021-03-08T16:00:00+02:00',
    '2021-03-08T15:00:00Z',
  ]);
  assert.deepEqual(store.latest(journalId, { entryType: 'departure' }).map((item) => item.entry_id), ['a']);
  assert.deepEqual(store.latest('another-journal'), []);
});

test('store: refuses a revision of an immutable entry', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T04:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T06:00:00Z', true)), { stored: false, reason: 'immutable' });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T07:00:00Z', false)), { stored: false, reason: 'immutable' });
  assert.equal(store.revisions('a').length, 1);

  // A mutable entry that becomes immutable with its second revision.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T04:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T05:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T06:00:00Z', false)), { stored: false, reason: 'immutable' });
});

test('store: refuses the same revision time twice, also with another offset', () => {
  const store = new EntryStore();

  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', false)), { stored: false, reason: 'duplicate-revision' });
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T17:00:00+02:00', false)), { stored: false, reason: 'duplicate-revision' });
  // The same time for another entry is no duplicate.
  assert.deepEqual(store.add(storeEntry('b', '2021-03-08T15:00:00Z', false)), { stored: true });
  assert.equal(store.revisions('a').length, 1);
});

test('store: keeps a rejected entry with its reason and its errors', () => {
  const store = new EntryStore();
  const entry = { entry_type: 'arrival' };
  const errors = [{ message: "must have required property 'port'", params: { missingProperty: 'port' } }];

  assert.deepEqual(store.rejected(), []);
  store.reject(entry, 'invalid-entry', errors);
  store.reject('not json', 'not-a-json-object');

  assert.deepEqual(store.rejected(), [
    { entry, reason: 'invalid-entry', errors },
    { entry: 'not json', reason: 'not-a-json-object', errors: [] },
  ]);
  assert.deepEqual(store.latest(journalId), []);
});

test('store: refuses a revision time that it cannot read', () => {
  const store = new EntryStore();
  // The date-time format of the schema accepts this text. Date.parse cannot read it.
  const unreadable = '2021-03-08T17:00:00+02';
  assert.ok(Number.isNaN(Date.parse(unreadable)));

  assert.deepEqual(store.add(storeEntry('a', unreadable, false)), { stored: false, reason: 'unreadable-revision' });
  assert.deepEqual(store.add(storeEntry('a', unreadable, false)), { stored: false, reason: 'unreadable-revision' });
  assert.deepEqual(store.revisions('a'), []);

  // Also after a readable revision, and before the immutable rule.
  assert.deepEqual(store.add(storeEntry('a', '2021-03-08T15:00:00Z', true)), { stored: true });
  assert.deepEqual(store.add(storeEntry('a', unreadable, false)), { stored: false, reason: 'unreadable-revision' });
  assert.equal(store.latest(journalId)[0]?.revision, '2021-03-08T15:00:00Z');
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

/** The reader's folder after lesson 5: lesson 4 complete, and the receiver. */
function receiverFolder(): ReaderFolder {
  const folder = correctedTripFolder();
  putReaderFiles(folder, lessonFiles, [
    'trip/departure-revision-2.json',
    'entry-classes.ts',
    'store.ts',
    'server.ts',
    'refused/arrival-without-port.json',
  ]);
  return folder;
}

/** A free port. Record mode uses port 3000, because the page shows it. */
async function receiverPort(): Promise<number> {
  if (recordMode) return 3000;
  const probe = createServer();
  // The same host as the receiver, so that the port is free for the same address.
  await new Promise<void>((resolveListen) => probe.listen(0, 'localhost', resolveListen));
  const address = probe.address();
  await new Promise<void>((resolveClose) => probe.close(() => resolveClose()));
  if (address === null || typeof address === 'string') throw new Error('No free port.');
  return address.port;
}

interface Receiver {
  folder: ReaderFolder;
  url: string;
  /** Posts a body as `curl --data` does. Returns the status and the body text. */
  post(body: string): Promise<{ status: number; body: string }>;
  /** Posts a file of the reader's folder. */
  send(readerPath: string): Promise<{ status: number; body: string }>;
  get(path: string): Promise<{ status: number; body: string }>;
  stdout(): string;
}

/** Starts the receiver in a reader folder. Stops it and removes the folder after the test. */
async function startReceiver(t: TestContext): Promise<Receiver> {
  const folder = receiverFolder();
  // dispose() kills a server that still runs. stop() waits until it has stopped.
  t.after(() => folder.dispose());
  const port = await receiverPort();
  const server = await folder.start('server.ts', { PORT: String(port) });
  t.after(() => server.stop());
  const url = `http://localhost:${port}`;
  const answer = async (response: Response): Promise<{ status: number; body: string }> => ({ status: response.status, body: await response.text() });
  const post = async (body: string) => answer(await fetch(`${url}/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
  return {
    folder,
    url,
    post,
    send: (readerPath) => post(readFileSync(join(folder.dir, readerPath), 'utf8')),
    get: async (path) => answer(await fetch(`${url}${path}`)),
    stdout: () => server.stdout(),
  };
}

test('lesson 5: accepts the departure', async (t) => {
  const receiver = await startReceiver(t);
  matchOutput(receiver.stdout(), 'samples/build-a-receiver/output/start.txt');

  const answer = await receiver.send('trip/departure.json');

  assert.equal(answer.status, 201, answer.body);
  assert.deepEqual(JSON.parse(answer.body), {
    accepted: true,
    entry_type: 'departure',
    entry_id: '1b0c5e2a-7d14-4f6b-9a3e-2c8d5f1a7b01',
    revision: '2021-03-08T04:00:00Z',
  });
  assert.ok(answer.body.endsWith('}\n'), answer.body);
  matchOutput(answer.body, 'samples/build-a-receiver/output/departure.txt');

  for (const name of ['fishing-activity', 'end-of-fishing', 'arrival']) {
    const other = await receiver.send(`trip/${name}.json`);
    assert.equal(other.status, 201, other.body);
    assert.equal(JSON.parse(other.body).entry_type, name);
    matchOutput(other.body, `samples/build-a-receiver/output/${name}.txt`);
  }
});

test('lesson 5: refuses an arrival without port with the error list', async (t) => {
  const receiver = await startReceiver(t);

  const answer = await receiver.send('refused/arrival-without-port.json');

  assert.equal(answer.status, 422, answer.body);
  const body = JSON.parse(answer.body);
  assert.equal(body.accepted, false);
  assert.equal(body.reason, 'invalid-entry');
  assert.equal(body.errors.length, 1, answer.body);
  assert.deepEqual(Object.keys(body.errors[0]), ['message', 'params']);
  assert.deepEqual(body.errors[0].params, { missingProperty: 'port' });
  assert.ok(answer.body.includes('port'), answer.body);
  assert.ok(!answer.body.includes('dataPath'), answer.body);
  assert.ok(!answer.body.includes('instancePath'), answer.body);
  matchOutput(answer.body, 'samples/build-a-receiver/output/arrival-without-port.txt');

  // The refused entry is not stored.
  const journal = JSON.parse((await receiver.get(`/entries?journal_id=${journalId}`)).body);
  assert.deepEqual(journal.entries, []);
});

test('lesson 5: refuses an unknown journal and an unknown entry type', async (t) => {
  const receiver = await startReceiver(t);
  const departure = JSON.parse(readFileSync(join(receiver.folder.dir, 'trip/departure.json'), 'utf8'));

  const unknownJournal = await receiver.post(JSON.stringify({ ...departure, journal_id: '00000000-0000-4000-8000-000000000000' }));
  const noJournal = await receiver.post(JSON.stringify({ ...departure, journal_id: undefined }));
  const unknownType = await receiver.post(JSON.stringify({ ...departure, entry_type: 'depart' }));
  const constructorType = await receiver.post(JSON.stringify({ ...departure, entry_type: 'constructor' }));
  // Rule 2 comes before rule 3: an unknown journal and an unknown type give the journal refusal.
  const both = await receiver.post(JSON.stringify({ ...departure, journal_id: '00000000-0000-4000-8000-000000000000', entry_type: 'depart' }));

  for (const answer of [unknownJournal, noJournal, both]) {
    assert.equal(answer.status, 422, answer.body);
    assert.deepEqual(JSON.parse(answer.body), { accepted: false, reason: 'unknown-journal' });
  }
  for (const answer of [unknownType, constructorType]) {
    assert.equal(answer.status, 422, answer.body);
    assert.deepEqual(JSON.parse(answer.body), { accepted: false, reason: 'unknown-entry-type' });
  }

  const unknownList = await receiver.get('/entries?journal_id=00000000-0000-4000-8000-000000000000');
  assert.equal(unknownList.status, 404, unknownList.body);
  const journal = JSON.parse((await receiver.get(`/entries?journal_id=${journalId}`)).body);
  assert.deepEqual(journal.entries, []);
});

test('lesson 5: refuses the same revision twice and the immutable departure revision', async (t) => {
  const receiver = await startReceiver(t);
  for (const name of ['departure', 'fishing-activity']) assert.equal((await receiver.send(`trip/${name}.json`)).status, 201);

  const first = await receiver.send('trip/fishing-activity-revision-2.json');
  const again = await receiver.send('trip/fishing-activity-revision-2.json');
  const immutable = await receiver.send('trip/departure-revision-2.json');

  assert.equal(first.status, 201, first.body);
  assert.deepEqual(JSON.parse(first.body), {
    accepted: true,
    entry_type: 'fishing-activity',
    entry_id: '2c1d6f3b-8e25-4a7c-8b4f-3d9e6a2b8c02',
    revision: '2021-03-08T15:00:00Z',
  });
  assert.equal(again.status, 409, again.body);
  assert.deepEqual(JSON.parse(again.body), { accepted: false, reason: 'duplicate-revision' });
  assert.equal(immutable.status, 409, immutable.body);
  assert.deepEqual(JSON.parse(immutable.body), { accepted: false, reason: 'immutable' });
  matchOutput(first.body, 'samples/build-a-receiver/output/fishing-activity-revision-2.txt');
  matchOutput(again.body, 'samples/build-a-receiver/output/fishing-activity-revision-2-again.txt');
  matchOutput(immutable.body, 'samples/build-a-receiver/output/departure-revision-2.txt');
});

test('lesson 5: lists the latest revision of each entry', async (t) => {
  const receiver = await startReceiver(t);
  // The posts of the lesson, in the order of the page, and the output file of each answer.
  const posts = [
    ['trip/departure.json', 'departure.txt'],
    ['trip/fishing-activity.json', 'fishing-activity.txt'],
    ['trip/end-of-fishing.json', 'end-of-fishing.txt'],
    ['trip/arrival.json', 'arrival.txt'],
    ['refused/arrival-without-port.json', 'arrival-without-port.txt'],
    ['trip/fishing-activity-revision-2.json', 'fishing-activity-revision-2.txt'],
    ['trip/fishing-activity-revision-2.json', 'fishing-activity-revision-2-again.txt'],
    ['trip/departure-revision-2.json', 'departure-revision-2.txt'],
  ];
  for (const [file, output] of posts) {
    const posted = await receiver.send(file ?? '');
    matchOutput(posted.body, `samples/build-a-receiver/output/${output}`);
  }

  const answer = await receiver.get(`/entries?journal_id=${journalId}`);

  assert.equal(answer.status, 200, answer.body);
  const body = JSON.parse(answer.body);
  assert.equal(body.journal_id, journalId);
  assert.deepEqual(body.entries.map((entry: { entry_type: string }) => entry.entry_type), ['departure', 'fishing-activity', 'end-of-fishing', 'arrival']);
  const read = (repoPath: string): unknown => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', repoPath), 'utf8'));
  assert.deepEqual(body.entries, [
    read('examples/entry/departure/fishing-trip.json'),
    read('examples/entry/fishing-activity/fishing-trip-revision-2.json'),
    read('examples/entry/end-of-fishing/fishing-trip.json'),
    read('examples/entry/arrival/fishing-trip.json'),
  ]);
  assert.ok(answer.body.includes('302'), answer.body);
  assert.ok(!answer.body.includes('320'), answer.body);
  assert.ok(!answer.body.includes('NLHAR'), answer.body);
  matchOutput(answer.body, 'samples/build-a-receiver/output/journal.txt');
});

test('lesson 5: a body that is not JSON, an array, and an empty body get a client error', async (t) => {
  const receiver = await startReceiver(t);

  for (const body of ['not json', '{"journal_id":', '[]', '[{"entry_type":"departure"}]', 'null', '"departure"', '42', 'true', '']) {
    const answer = await receiver.post(body);
    assert.equal(answer.status, 400, `${JSON.stringify(body)}: ${answer.body}`);
    assert.deepEqual(JSON.parse(answer.body), { accepted: false, reason: 'not-a-json-object' });
  }

  // The receiver still runs and accepts an entry.
  const departure = await receiver.send('trip/departure.json');
  assert.equal(departure.status, 201, departure.body);
  const unknownRoute = await receiver.get('/journals');
  assert.equal(unknownRoute.status, 404, unknownRoute.body);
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
  assert.equal((await receiver.send('trip/departure.json')).status, 201);
});

/** Sends a request with a raw request target, which fetch does not allow. */
function rawRequest(url: string, method: string, path: string): Promise<{ status: number; body: string }> {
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

test('lesson 5: refuses a revision time that the store cannot read', async (t) => {
  const receiver = await startReceiver(t);
  const activity = JSON.parse(readFileSync(join(receiver.folder.dir, 'trip/fishing-activity.json'), 'utf8'));
  const body = JSON.stringify({ ...activity, revision: '2021-03-08T17:00:00+02' });

  for (const answer of [await receiver.post(body), await receiver.post(body)]) {
    assert.equal(answer.status, 409, answer.body);
    assert.deepEqual(JSON.parse(answer.body), { accepted: false, reason: 'unreadable-revision' });
  }
  const journal = JSON.parse((await receiver.get(`/entries?journal_id=${journalId}`)).body);
  assert.deepEqual(journal.entries, []);
});

test('lesson 5: answers a client error for a wrong route, a wrong method, and a malformed target', async (t) => {
  const receiver = await startReceiver(t);

  const noJournal = await receiver.get('/entries');
  assert.equal(noJournal.status, 404, noJournal.body);
  assert.deepEqual(JSON.parse(noJournal.body), { reason: 'unknown-journal' });

  const wrongMethod = await rawRequest(receiver.url, 'PUT', '/entries');
  assert.equal(wrongMethod.status, 404, wrongMethod.body);
  assert.deepEqual(JSON.parse(wrongMethod.body), { reason: 'unknown-route' });

  const malformed = await rawRequest(receiver.url, 'GET', '//[');
  assert.equal(malformed.status, 400, malformed.body);
  assert.deepEqual(JSON.parse(malformed.body), { reason: 'malformed-request-target' });

  // The receiver still runs.
  assert.equal((await receiver.send('trip/departure.json')).status, 201);
});

test('lesson 5: the store of the receiver keeps each refusal with its reason', async (t) => {
  const folder = receiverFolder();
  t.after(() => folder.dispose());
  const port = await receiverPort();
  // The probe records the store of the server through EntryStore.prototype.reject.
  // It sends a rule 4 refusal and a store refusal, then prints rejected().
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
    `      return await fetch('http://localhost:${port}/entries', { method: 'POST', body: readFileSync(file, 'utf8') });`,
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
  assert.equal(rejected[0]?.reason, 'invalid-entry');
  assert.equal(rejected[0]?.entry.entry_type, 'arrival');
  assert.equal(rejected[0]?.errors.length, 1);
  assert.deepEqual(Object.keys(rejected[0]?.errors[0] as object), ['message', 'params']);
  assert.equal(rejected[1]?.reason, 'immutable');
  assert.equal(rejected[1]?.entry.entry_type, 'departure');
  assert.deepEqual(rejected[1]?.errors, []);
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

// The guides with code blocks in the page: the code blocks, joined in page order, make one file.
for (const [page, success] of [
  ['how-to/create-a-journal.mdx', 'The journal is valid.\n'],
  ['how-to/validate-an-entry.mdx', 'The entry is valid.\n'],
]) {
  test(`how-to: the ts code blocks of ${page} run as one file`, (t) => {
    const folder = makeReaderFolder();
    t.after(() => folder.dispose());
    const blocks = tsBlocks(readPage(page ?? ''));
    assert.ok(blocks.length > 1, `${page} has ${blocks.length} ts code blocks.`);
    folder.write('guide.ts', blocks.join('\n'));

    const result = folder.run('guide.ts');

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, success);
  });
}

// The pages and the tests: these tests read the pages as text.

test('pages: each titled code block of a lesson is a file of the reader folder', () => {
  const pages = [
    ...readPages('tutorials').map((page) => ({ page, table: lessonFiles })),
    { page: readPage('how-to/map-vessel-data.mdx'), table: vesselGuideFiles },
  ];
  let titled = 0;
  for (const { page, table } of pages) {
    for (const block of codeBlocks(page)) {
      if (block.title === undefined) continue;
      titled += 1;
      assert.equal(block.repoPaths.length, 1, `${page.path}: the block "${block.title}" joins several files.`);
      assert.equal(block.repoPaths[0], table[block.title], `${page.path}: the block "${block.title}" shows ${block.repoPaths[0]}.`);
    }
  }
  assert.equal(titled, Object.keys(lessonFiles).length + Object.keys(vesselGuideFiles).length);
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
