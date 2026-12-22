import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs, parseReleaseTag, plannedRelease, prefixBase } from './build-site.ts';

test('plannedRelease removes the prerelease part of a package version', () => {
  assert.equal(plannedRelease('0.2.1'), '0.2.1');
  assert.equal(plannedRelease('0.3.0-next.0'), '0.3.0');
  assert.equal(plannedRelease('0.3.0-next.12'), '0.3.0');
  assert.throws(() => plannedRelease('next'), /Not a release tag/);
});

test('prefixBase moves root-absolute links under the base', () => {
  assert.equal(prefixBase('<a href="/reference/entry/departure/">', '/next/'), '<a href="/next/reference/entry/departure/">');
  assert.equal(prefixBase('<a href="/schema/core/port.json">', '/next/'), '<a href="/next/schema/core/port.json">');
  assert.equal(prefixBase('<img src="/logo.svg">', '/next/'), '<img src="/next/logo.svg">');
  assert.equal(prefixBase('<a href="/">', '/next/'), '<a href="/next/">');
});

test('prefixBase leaves other links alone', () => {
  for (const html of [
    '<link href="/next/_astro/a.css">',
    '<a href="https://poseidat.org/">',
    '<a href="//example.org/x">',
    '<a href="#codes">',
    '<a href="../core/port/">',
  ]) assert.equal(prefixBase(html, '/next/'), html);
});

test('prefixBase works for a line base', () => {
  assert.equal(prefixBase('<a href="/reference/">', '/0.2/'), '<a href="/0.2/reference/">');
  assert.equal(prefixBase('<a href="/0.2/x">', '/0.2/'), '<a href="/0.2/x">');
});

test('parseReleaseTag splits a release tag', () => {
  assert.deepEqual(parseReleaseTag('v0.2.1'), { tag: 'v0.2.1', version: '0.2.1', line: '0.2' });
});

test('parseReleaseTag rejects anything else', () => {
  for (const tag of ['0.2.1', 'v0.2', 'v0.2.0-rc.1', '-x', 'master', 'v1.2.3; rm -rf x', 'v1.2.3 ', '']) {
    assert.throws(() => parseReleaseTag(tag), /release tag/i, tag);
  }
});

test('parseArgs reads the three modes', () => {
  assert.deepEqual(parseArgs(['next', '--out', 'x']), { mode: 'next', out: 'x' });
  assert.deepEqual(parseArgs(['release', '--ref', 'v0.2.1', '--out', 'x']), { mode: 'release', ref: 'v0.2.1', out: 'x' });
  assert.deepEqual(parseArgs(['preview']), { mode: 'preview' });
});

test('parseArgs rejects wrong input', () => {
  for (const argv of [
    [],
    ['bogus'],
    ['next'],
    ['release', '--out', 'x'],
    ['release', '--ref', 'master', '--out', 'x'],
    ['release', '--ref', 'v0.2.1'],
    ['next', '--out', 'x', '--bogus'],
    ['next', '--out'],
    ['preview', 'extra'],
  ]) assert.throws(() => parseArgs(argv), Error, argv.join(' '));
});

test('the script started through a symbolic link runs its main flow', () => {
  const base = mkdtempSync(join(tmpdir(), 'build-site-link-'));
  try {
    const link = join(base, 'build-site.ts');
    symlinkSync(join(import.meta.dirname, 'build-site.ts'), link);
    const run = spawnSync(process.execPath, [link], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Usage/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
