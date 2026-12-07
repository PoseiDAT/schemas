import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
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
