import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menuEntries, targetUrl } from './version-menu.ts';

const versions = {
  latest: '0.2',
  lines: [
    { line: '0.2', version: '0.2.1', path: '/0.2/' },
    { line: '0.1', version: '0.1.4', path: '/0.1/' },
  ],
  next: { path: '/next/' },
};

function currentLabels(base: string): string[] {
  return menuEntries(versions, base)
    .filter((entry) => entry.current)
    .map((entry) => entry.label);
}

test('menuEntries lists the latest line, the older lines and next', () => {
  assert.deepEqual(menuEntries(versions, '/'), [
    { label: '0.2.1 (latest)', path: '/', current: true },
    { label: '0.1.4', path: '/0.1/', current: false },
    { label: 'next (unreleased)', path: '/next/', current: false },
  ]);
});

test('menuEntries marks the entry of the base as current', () => {
  assert.deepEqual(currentLabels('/0.1/'), ['0.1.4']);
  assert.deepEqual(currentLabels('/next/'), ['next (unreleased)']);
  assert.deepEqual(currentLabels('/next'), ['next (unreleased)']);
});

test('the folder of the latest line marks the latest entry as current', () => {
  assert.deepEqual(currentLabels('/0.2/'), ['0.2.1 (latest)']);
});

test('menuEntries without next lists only the lines', () => {
  const withoutNext = { latest: versions.latest, lines: versions.lines };
  assert.deepEqual(
    menuEntries(withoutNext, '/').map((entry) => entry.label),
    ['0.2.1 (latest)', '0.1.4'],
  );
});

test('menuEntries without a release lists only next', () => {
  assert.deepEqual(menuEntries({ latest: null, lines: [], next: { path: '/next/' } }, '/next/'), [
    { label: 'next (unreleased)', path: '/next/', current: true },
  ]);
});

test('menuEntries gives no entry for bad input', () => {
  const badInputs: unknown[] = [
    null,
    'text',
    {},
    { lines: 'x' },
    { latest: '0.2', lines: [{ line: '0.2', path: '/0.2/' }] },
    { latest: '0.2', lines: [{ line: '0.2', version: '0.2.1', path: 'javascript:alert(1)' }] },
    { latest: '0.2', lines: [{ line: '0.2', version: '0.2.1', path: '//example.org/' }] },
    { latest: null, lines: [], next: { path: '//example.org/' } },
  ];
  for (const input of badInputs) {
    assert.deepEqual(menuEntries(input, '/'), [], JSON.stringify(input));
  }
});

test('targetUrl puts the same page under another base', () => {
  assert.equal(targetUrl('/next/reference/core/journal/', '/next/', '/0.1/'), '/0.1/reference/core/journal/');
  assert.equal(targetUrl('/tutorials/first-journal/', '/', '/next/'), '/next/tutorials/first-journal/');
  assert.equal(targetUrl('/0.1/', '/0.1/', '/'), '/');
});

test('targetUrl gives the new base for a pathname outside the old base', () => {
  assert.equal(targetUrl('/other/', '/0.1/', '/next/'), '/next/');
});

test('targetUrl stays on the site for a pathname with doubled slashes', () => {
  assert.equal(targetUrl('/0.0//x/', '/0.0/', '/'), '/x/');
  assert.equal(targetUrl('//x/', '/', '/next/'), '/next/x/');
});
