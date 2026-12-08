import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createRequire } from 'node:module';
import { conformanceDir, readManifest, readSample } from './conformance.ts';
import { startReceiver } from './receiver.ts';

// The package is not installed in docs/. Load the built package of the repository root.
const schemas = createRequire(import.meta.url)('../../lib/index.js') as Record<string, new (data: unknown) => { validate(): unknown[] }>;

const entryClassNames: Record<string, string> = {
  'arrival': 'ArrivalEntry',
  'departure': 'DepartureEntry',
  'device-measurement': 'DeviceMeasurementEntry',
  'end-of-fishing': 'EndOfFishingEntry',
  'equipment-inventory': 'EquipmentInventoryEntry',
  'fishing-activity': 'FishingActivityEntry',
  'route': 'RouteEntry',
  'vessel-registration': 'VesselRegistrationEntry',
  'zone-enter': 'ZoneEnterEntry',
  'zone-exit': 'ZoneExitEntry',
};

// Read entry_type before the constructor, because the constructor replaces it.
function entryFor(document: Record<string, unknown>): { validate(): unknown[] } | undefined {
  const entryType = document.entry_type;
  if (typeof entryType !== 'string' || !Object.hasOwn(entryClassNames, entryType)) return undefined;
  const EntryClass = schemas[entryClassNames[entryType] as string] as new (data: unknown) => { validate(): unknown[] };
  return new EntryClass(document);
}

const groups = ['trip', 'minimal', 'invalid'];

function filesOnDisk(): string[] {
  return groups
    .flatMap((group) => readdirSync(join(conformanceDir, group)).filter((name) => name.endsWith('.json')).map((name) => `${group}/${name}`))
    .sort();
}

test('manifest: each file of trip/, minimal/ and invalid/ is in the manifest, and each manifest file exists', () => {
  const listed = readManifest().samples.map((sample) => sample.file).sort();
  assert.deepEqual(listed, filesOnDisk());
  assert.equal(listed.length, 28);
});

test('manifest: each sample validates as its schema column says', () => {
  for (const sample of readManifest().samples) {
    const document = readSample(sample.file);
    const entry = entryFor(document);
    assert.ok(entry, `${sample.file}: no entry class for its entry_type`);
    const errors = entry.validate();
    if (sample.schema === 'valid') assert.equal(errors.length, 0, `${sample.file}: ${JSON.stringify(errors)}`);
    else assert.ok(errors.length > 0, `${sample.file}: expected schema errors`);
  }
});

test('manifest: each after value names a sample of trip/ that comes earlier in the list', () => {
  const files = readManifest().samples.map((sample) => sample.file);
  for (const sample of readManifest().samples) {
    if (sample.after === undefined) continue;
    assert.ok(sample.after.startsWith('trip/'), `${sample.file}: after is not in trip/`);
    const at = files.indexOf(sample.after);
    assert.ok(at >= 0, `${sample.file}: after names an unknown sample ${sample.after}`);
    assert.ok(at < files.indexOf(sample.file), `${sample.file}: ${sample.after} is not earlier`);
  }
});

test('manifest: a rejected sample has a rule, an accepted sample has none', () => {
  for (const sample of readManifest().samples) {
    if (sample.outcome === 'rejected') assert.ok(sample.rule, `${sample.file}: a rejected sample needs a rule`);
    else assert.equal(sample.rule, undefined, `${sample.file}: an accepted sample has no rule`);
  }
});

function journalDocuments(): Map<string, Record<string, unknown>> {
  const manifest = readManifest();
  return new Map(manifest.journals.map((file) => [file, JSON.parse(readFileSync(join(conformanceDir, file), 'utf8')) as Record<string, unknown>]));
}

const JournalClass = schemas.Journal as new (data: unknown) => { validate(): unknown[] };

test('journals: each journal document is valid for the journal schema', () => {
  const documents = journalDocuments();
  assert.equal(documents.size, 2);
  for (const [file, data] of documents) {
    const errors = new JournalClass(data).validate();
    assert.equal(errors.length, 0, `${file}: ${JSON.stringify(errors)}`);
  }
});

test('journals: each sample has the journal_id of one of the two documents', () => {
  const documents = journalDocuments();
  const tripId = documents.get('journals/trip.json')?.journal_id;
  const minimalId = documents.get('journals/minimal.json')?.journal_id;
  assert.ok(tripId && minimalId && tripId !== minimalId);
  for (const sample of readManifest().samples) {
    const expected: unknown = sample.file.startsWith('minimal/') ? minimalId : tripId;
    assert.equal(readSample(sample.file).journal_id, expected, sample.file);
  }
});

test('conformance: the lesson receiver accepts and rejects each sample as the manifest says', async (t) => {
  // The receiver holds the two journal documents of the manifest. It takes a free port, also in record mode.
  const journals = Object.fromEntries(readManifest().journals.map((file) => [basename(file), `public/conformance/${file}`]));
  const receiver = await startReceiver(t, { journals, fixedPort: false });

  for (const sample of readManifest().samples) {
    const answer = await receiver.post(readFileSync(join(conformanceDir, sample.file), 'utf8'));
    let body: { error?: { rule?: string } } = {};
    try {
      body = JSON.parse(answer.body) as { error?: { rule?: string } };
    } catch {
      assert.fail(`${sample.file}: the answer is not JSON: ${answer.status} ${answer.body}`);
    }
    if (sample.outcome === 'accepted') {
      assert.equal(answer.status, 200, `${sample.file}: expected accepted, got ${answer.status} ${answer.body}`);
    } else {
      assert.ok(answer.status >= 400, `${sample.file}: expected rejected, got ${answer.status} ${answer.body}`);
      assert.equal(body.error?.rule, sample.rule, `${sample.file}: expected rule ${sample.rule}, got ${answer.body}`);
    }
  }
});
