import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';

const NOTES = fileURLToPath(new URL('./fixtures/notes', import.meta.url));
const EXAMPLES = fileURLToPath(new URL('./fixtures/examples', import.meta.url));

function present<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) assert.fail(`Expected ${what} to be present, but it is absent`);
  return value;
}

function tmpDir(t: TestContext, files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'inputs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    const path = join(dir, rel);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

test('loadNotes returns the notes by slug with the right parts filled', () => {
  const notes = loadNotes(NOTES);
  assert.deepEqual([...notes.keys()].sort(), ['entry/thing', 'enum/color']);
  assert.deepEqual(notes.get('enum/color'), { markdown: null, codes: { RED: 'Red' } });
  const thing = present(notes.get('entry/thing'), 'the notes of entry/thing');
  assert.match(present(thing.markdown, 'the markdown of entry/thing'), /\w/);
  assert.equal(thing.codes, null);
});

test('loadExamples returns the example with its name and the text on disk', () => {
  const examples = loadExamples(EXAMPLES);
  assert.deepEqual([...examples.keys()], ['entry/thing']);
  const list = present(examples.get('entry/thing'), 'the examples of entry/thing');
  assert.equal(list.length, 1);
  const first = present(list[0], 'the first example of entry/thing');
  assert.equal(first.name, 'minimal');
  assert.equal(JSON.parse(first.json).kind, 'thing');
});

test('a directory that does not exist gives an empty map', () => {
  assert.equal(loadNotes('/no/such/dir').size, 0);
  assert.equal(loadExamples('/no/such/dir').size, 0);
});

test('an unknown file in the notes folder fails and is named', t => {
  const dir = tmpDir(t, { 'entry/thing.txt': 'x' });
  assert.throws(() => loadNotes(dir), /entry\/thing\.txt/);
});

test('an unknown file in the examples folder fails and is named', t => {
  const dir = tmpDir(t, { 'entry/stray.json': '{}' });
  assert.throws(() => loadExamples(dir), /entry\/stray\.json/);
});

test('.DS_Store is ignored', t => {
  const dir = tmpDir(t, { '.DS_Store': 'x', 'entry/.DS_Store': 'x' });
  assert.equal(loadNotes(dir).size, 0);
  assert.equal(loadExamples(dir).size, 0);
});

test('a codes file that is not valid JSON fails and is named', t => {
  const dir = tmpDir(t, { 'enum/color.codes.json': '{nope' });
  assert.throws(() => loadNotes(dir), /enum\/color\.codes\.json/);
});

test('an example that is not valid JSON fails and is named', t => {
  const dir = tmpDir(t, { 'entry/thing/bad.json': '{nope' });
  assert.throws(() => loadExamples(dir), /entry\/thing\/bad\.json/);
});

test('loadNotes accepts a three-segment slug', t => {
  const dir = tmpDir(t, {
    'core/measurement/position.md': 'Text.\n',
    'core/measurement/scale.codes.json': '{"A": "a"}',
  });
  const notes = loadNotes(dir);
  assert.deepEqual([...notes.keys()].sort(), ['core/measurement/position', 'core/measurement/scale']);
  assert.equal(present(notes.get('core/measurement/position'), 'the position notes').markdown, 'Text.');
  assert.deepEqual(present(notes.get('core/measurement/scale'), 'the scale notes').codes, { A: 'a' });
});

test('loadExamples accepts a three-segment slug', t => {
  const dir = tmpDir(t, { 'core/measurement/position/basic.json': '{"a": 1}' });
  const examples = loadExamples(dir);
  assert.deepEqual([...examples.keys()], ['core/measurement/position']);
  const list = present(examples.get('core/measurement/position'), 'the position examples');
  assert.equal(present(list[0], 'the first position example').name, 'basic');
});
