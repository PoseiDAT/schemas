import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { generate } from './generate.ts';
import type { GenerateOptions } from './generate.ts';
import { loadSchemas } from './schemas.ts';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const REAL_SCHEMA_DIR = fileURLToPath(new URL('../../src/schema', import.meta.url));
const DOCS_DIR = fileURLToPath(new URL('..', import.meta.url));

function tempDir(t: TestContext): string {
  const tmp = mkdtempSync(join(tmpdir(), 'generate-test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  return tmp;
}

const fixtureOptions = (tmp: string): GenerateOptions => ({
  schemaDir: fixture('schemas'),
  notesDir: fixture('notes'),
  examplesDir: fixture('examples'),
  outDir: join(tmp, 'out'),
  publicDir: join(tmp, 'public'),
});

test('generate writes pages, the index and raw copies', (t) => {
  const tmp = tempDir(t);
  const result = generate(fixtureOptions(tmp));
  assert.deepEqual(result, { pages: 4, codesWithoutMeaning: 1 });
  assert.ok(existsSync(join(tmp, 'out/entry/thing.md')));
  assert.ok(existsSync(join(tmp, 'out/core/base.md')));
  assert.ok(existsSync(join(tmp, 'out/enum/color.md')));
  assert.ok(existsSync(join(tmp, 'out/index.md')));
  assert.ok(existsSync(join(tmp, 'public/entry/thing.json')));
  assert.deepEqual(
    readFileSync(join(tmp, 'public/entry/thing.json')),
    readFileSync(join(fixture('schemas'), 'entry/thing.json')),
  );
});

test('generate removes files of an earlier run', (t) => {
  const tmp = tempDir(t);
  mkdirSync(join(tmp, 'out'), { recursive: true });
  mkdirSync(join(tmp, 'public'), { recursive: true });
  writeFileSync(join(tmp, 'out/stale.md'), 'old');
  writeFileSync(join(tmp, 'public/stale.json'), '{}');
  generate(fixtureOptions(tmp));
  assert.equal(existsSync(join(tmp, 'out/stale.md')), false);
  assert.equal(existsSync(join(tmp, 'public/stale.json')), false);
  assert.ok(existsSync(join(tmp, 'out/index.md')));
});

test('generate rejects an unknown keyword before it writes anything', (t) => {
  const tmp = tempDir(t);
  const schemaDir = join(tmp, 'schemas');
  mkdirSync(join(schemaDir, 'core'), { recursive: true });
  writeFileSync(join(schemaDir, 'core/bad.json'), JSON.stringify({
    $id: 'https://poseidat.org/schema/core/bad.json',
    title: 'Bad',
    type: 'object',
    maximum: 3,
  }));
  assert.throws(
    () => generate({ ...fixtureOptions(tmp), schemaDir }),
    /Unknown keyword "maximum" in core\/bad\.json/,
  );
  assert.equal(existsSync(join(tmp, 'out')), false);
});

test('generate accepts the real schemas', (t) => {
  const tmp = tempDir(t);
  const result = generate({
    schemaDir: REAL_SCHEMA_DIR,
    notesDir: join(DOCS_DIR, 'schema-notes'),
    examplesDir: join(DOCS_DIR, 'examples'),
    outDir: join(tmp, 'out'),
    publicDir: join(tmp, 'public'),
  });
  assert.equal(result.pages, loadSchemas(REAL_SCHEMA_DIR).length + 1);
});
