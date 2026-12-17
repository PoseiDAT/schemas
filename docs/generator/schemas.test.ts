import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { ID_PREFIX, assertKnownKeywords, loadSchemas } from './schemas.ts';
import type { SchemaFile } from './types.ts';

const FIXTURES = fileURLToPath(new URL('./fixtures/schemas', import.meta.url));

function file(schema: Record<string, unknown>): SchemaFile {
  return { slug: 'core/x', relPath: 'core/x.json', id: ID_PREFIX + 'core/x.json', schema };
}

test('loadSchemas returns every schema, sorted by slug', () => {
  const files = loadSchemas(FIXTURES);
  assert.deepEqual(files.map(f => f.slug), ['core/base', 'entry/thing', 'enum/color']);
  assert.equal(files[1].id, 'https://poseidat.org/schema/entry/thing.json');
  assert.equal(files[1].relPath, 'entry/thing.json');
});

test('loadSchemas fails if an $id does not match the path', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'schemas-'));
  mkdirSync(join(tmp, 'core'));
  writeFileSync(join(tmp, 'core', 'a.json'), JSON.stringify({ $id: ID_PREFIX + 'core/b.json' }));
  assert.throws(() => loadSchemas(tmp), /core\/a\.json.*\$id/);
});

test('loadSchemas finds schemas in nested folders', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'schemas-'));
  mkdirSync(join(tmp, 'core', 'measurement'), { recursive: true });
  writeFileSync(
    join(tmp, 'core', 'measurement', 'p.json'),
    JSON.stringify({ $id: ID_PREFIX + 'core/measurement/p.json' }),
  );
  const files = loadSchemas(tmp);
  assert.deepEqual(files.map(f => f.slug), ['core/measurement/p']);
  assert.equal(files[0].relPath, 'core/measurement/p.json');
});

test('assertKnownKeywords accepts the fixtures', () => {
  const files = loadSchemas(FIXTURES);
  assert.equal(files.length, 3);
  for (const f of files) assert.doesNotThrow(() => assertKnownKeywords(f));
});

test('assertKnownKeywords names an unknown keyword, its file and its location', () => {
  const f = file({
    type: 'object',
    properties: { a: { type: 'string', contentEncoding: 'base64' } },
  });
  assert.throws(() => assertKnownKeywords(f), /contentEncoding.*core\/x\.json.*properties\/a/);
});

test('assertKnownKeywords rejects an unknown keyword at the root', () => {
  assert.throws(
    () => assertKnownKeywords(file({ type: 'object', not: {} })),
    /Unknown keyword "not" in core\/x\.json at \//,
  );
});

test('a property with the name of a keyword is not a keyword', () => {
  const f = file({
    type: 'object',
    properties: {
      type: { $ref: ID_PREFIX + 'enum/color.json' },
      format: { type: 'string' },
    },
  });
  assert.doesNotThrow(() => assertKnownKeywords(f));
});
