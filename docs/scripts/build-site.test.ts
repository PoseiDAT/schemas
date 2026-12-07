import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, pickReleaseRef, prefixBase } from './build-site.ts';

test('pickReleaseRef takes the highest version tag', () => {
  assert.equal(pickReleaseRef(['v0.0.15', 'v0.1.0', 'v0.0.9', 'nightly']), 'v0.1.0');
  assert.equal(pickReleaseRef(['v0.9.0', 'v0.10.0']), 'v0.10.0');
  assert.equal(pickReleaseRef([]), null);
});

test('pickReleaseRef ignores pre-release tags', () => {
  assert.equal(pickReleaseRef(['v0.1.0', 'v1.0.0-rc.1']), 'v0.1.0');
  assert.equal(pickReleaseRef(['v1.0.0-rc.1']), null);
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

test('parseArgs reads --release-ref', () => {
  assert.deepEqual(parseArgs(['--release-ref', 'v0.2.0']), { releaseRef: 'v0.2.0' });
  assert.deepEqual(parseArgs([]), { releaseRef: null });
});
