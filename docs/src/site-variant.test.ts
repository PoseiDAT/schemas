import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bannerFor, siteVariant } from './site-variant.ts';

test('no DOCS_BASE gives the root variant', () => {
  assert.deepEqual(siteVariant({}), { kind: 'root', base: '/' });
  assert.deepEqual(siteVariant({ DOCS_BASE: '/' }), { kind: 'root', base: '/' });
});

test('/next/ gives the next variant', () => {
  assert.deepEqual(siteVariant({ DOCS_BASE: '/next/' }), { kind: 'next', base: '/next/' });
});

test('a line base needs a matching DOCS_VERSION', () => {
  assert.deepEqual(siteVariant({ DOCS_BASE: '/0.2/', DOCS_VERSION: '0.2.1' }), {
    kind: 'line',
    base: '/0.2/',
    version: '0.2.1',
  });
  assert.throws(() => siteVariant({ DOCS_BASE: '/0.2/' }), /DOCS_VERSION/);
  assert.throws(() => siteVariant({ DOCS_BASE: '/0.2/', DOCS_VERSION: '0.3.0' }), /DOCS_VERSION/);
  assert.throws(() => siteVariant({ DOCS_BASE: '/0.2/', DOCS_VERSION: '0.2' }), /DOCS_VERSION/);
});

test('any other base is an error', () => {
  for (const base of ['next', '/next', '/docs/', '/0.2', '//', '/0.2/x/']) {
    assert.throws(() => siteVariant({ DOCS_BASE: base }), /DOCS_BASE/);
  }
});

test('bannerFor gives the text of each variant', () => {
  assert.equal(bannerFor({ kind: 'root', base: '/' }), null);
  assert.equal(
    bannerFor({ kind: 'next', base: '/next/' }),
    'This page describes unreleased changes. <a href="https://poseidat.org/">Go to the released documentation.</a>',
  );
  assert.equal(
    bannerFor({ kind: 'line', base: '/0.2/', version: '0.2.1' }),
    'This page describes version 0.2.1. <a href="https://poseidat.org/">Go to the latest released documentation.</a>',
  );
});
