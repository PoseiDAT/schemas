import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { generate, summaryLines } from './generate.ts';
import type { GenerateOptions } from './generate.ts';
import { loadSchemas } from './schemas.ts';
import { assertTreeBlock, idsOf } from './tree-checks.ts';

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
  assert.deepEqual(result, { pages: 4, codesWithoutMeaning: 1, requiredWithoutProperty: [] });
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

test('generate rejects a schema in a new top-level folder before it deletes anything', (t) => {
  const tmp = tempDir(t);
  const schemaDir = join(tmp, 'schemas');
  cpSync(fixture('schemas'), schemaDir, { recursive: true });
  mkdirSync(join(schemaDir, 'extra'));
  writeFileSync(join(schemaDir, 'extra/x.json'), JSON.stringify({
    $id: 'https://poseidat.org/schema/extra/x.json',
    title: 'X',
    type: 'object',
  }));
  mkdirSync(join(tmp, 'out'), { recursive: true });
  writeFileSync(join(tmp, 'out/stale.md'), 'old');
  assert.throws(() => generate({ ...fixtureOptions(tmp), schemaDir }), /extra\/x\.json/);
  assert.ok(existsSync(join(tmp, 'out/stale.md')));
  assert.equal(existsSync(join(tmp, 'public')), false);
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
  const schemas = loadSchemas(REAL_SCHEMA_DIR);
  assert.equal(result.pages, schemas.length + 1);
  // The real schemas have shapes that the fixtures do not have: four levels, one schema under several rows.
  let trees = 0;
  for (const { slug } of schemas) {
    const page = readFileSync(join(tmp, 'out', `${slug}.md`), 'utf8');
    const block = /\n## Properties\n\n([^]*?)(?:\n\n|\n$)/.exec(page)?.[1];
    if (block === undefined) {
      assert.match(page, /\n## Codes\n/, `${slug} has no properties and no codes`);
      continue;
    }
    trees += 1;
    assertTreeBlock(block, slug);
    assert.equal(page.split('class="schema-tree').length - 1, 1, `${slug}: the tree is more than one block`);
    // A link from the Extends line needs its label in the tree.
    for (const match of page.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(idsOf(block).includes(match[1]), `${slug}: no element has the id ${match[1]}`);
  }
  assert.ok(trees > 40, `only ${trees} pages have a tree`);
  for (const slug of ['fishing-gear-loss', 'fishing-gear-retrieve', 'fishing-gear-shot']) {
    const page = readFileSync(join(tmp, 'out/core', `${slug}.md`), 'utf8');
    assert.ok(page.includes('Also required: <code>data</code>. The schema defines no property with this name.'), slug);
  }
});

test('summaryLines prints the page count and adds a line for required names without a property', () => {
  const clean = { pages: 4, codesWithoutMeaning: 1, requiredWithoutProperty: [] };
  assert.deepEqual(summaryLines(clean), ['Generated 4 pages. Enum codes without a meaning: 1.']);
  const found = summaryLines({
    ...clean,
    requiredWithoutProperty: [{ slug: 'core/a', names: ['data'] }, { slug: 'core/b', names: ['x', 'y'] }],
  });
  assert.deepEqual(found, [
    'Generated 4 pages. Enum codes without a meaning: 1.',
    'Required names without a property: 3 (core/a: data; core/b: x, y)',
  ]);
});
