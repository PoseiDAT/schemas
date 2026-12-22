import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';

/**
 * Runs the script of the tree (public/property-tree.js) against a small stand-in for the page.
 * The stand-in has only what the script uses. A check in a real browser is not part of the tests.
 */

type Listener = (event: FakeEvent) => void;
interface FakeEvent {
  target: El;
  clientX: number;
  clientY: number;
  detail: number;
}

class El {
  tag: string;
  classes: string[];
  attrs: Record<string, string>;
  children: El[];
  parentElement: El | null = null;
  open = false;
  hidden: boolean;
  dataset: Record<string, string> = {};
  scrolled = 0;
  private listeners = new Map<string, Listener[]>();

  constructor(tag: string, attrs: Record<string, string> = {}, children: El[] = []) {
    this.tag = tag;
    this.attrs = attrs;
    this.classes = (attrs.class ?? '').split(' ').filter(Boolean);
    this.hidden = 'hidden' in attrs;
    for (const [name, value] of Object.entries(attrs)) {
      if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-(.)/g, (_, c: string) => c.toUpperCase())] = value;
    }
    this.children = children;
    for (const child of children) child.parentElement = this;
  }

  get tagName() { return this.tag.toUpperCase(); }
  get id() { return this.attrs.id ?? ''; }
  get classList() { return { contains: (name: string) => this.classes.includes(name) }; }

  /** Knows `tag`, `.class` and `[attribute]`. */
  matches(selector: string): boolean {
    if (selector.startsWith('.')) return this.classes.includes(selector.slice(1));
    if (selector.startsWith('[')) return selector.slice(1, -1) in this.attrs;
    return this.tag === selector;
  }

  /** This element and each element above it. */
  path(): El[] { return [this, ...(this.parentElement?.path() ?? [])]; }

  closest(selector: string): El | null { return this.path().find(item => item.matches(selector)) ?? null; }

  descendants(): El[] { return this.children.flatMap(child => [child, ...child.descendants()]); }

  /** Knows the selectors of `matches`, `:scope > x` and `a b`. */
  querySelectorAll(selector: string): El[] {
    if (selector.startsWith(':scope > ')) return this.children.filter(child => child.matches(selector.slice(9)));
    const [first, ...rest] = selector.split(' ');
    const found = this.descendants().filter(el => el.matches(first));
    return rest.length === 0 ? found : found.flatMap(el => el.querySelectorAll(rest.join(' ')));
  }

  querySelector(selector: string): El | null { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type: string, listener: Listener) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  scrollIntoView() { this.scrolled += 1; }

  /** The event goes to this element and then to each element above it. */
  fire(type: string, more: Partial<FakeEvent> = {}) {
    const event: FakeEvent = { target: this, clientX: 0, clientY: 0, detail: 1, ...more };
    for (const item of this.path()) {
      for (const listener of item.listeners.get(type) ?? []) listener(event);
    }
  }
}

const el = (tag: string, attrs: Record<string, string> = {}, children: El[] = []) => new El(tag, attrs, children);

/** A tree with one leaf row and a row `value` that opens to a row `position` that opens to a row `latitude`. */
function page(hash = '') {
  const head = (name: string) => el('div', { class: 'st-head' }, [
    el('code', { class: 'st-name' }),
    el('span', { class: 'st-type' }, [el('a', { href: '/reference/x/' }), el('a', { class: 'st-anchor', href: `#${name}` })]),
  ]);
  const branch = (id: string, rows: El[]) => el('li', { class: 'st-row st-branch', id }, [
    head(id),
    el('div', { class: 'st-desc' }),
    el('details', {}, [el('summary'), el('div', { class: 'st-children' }, [el('ul', {}, rows)])]),
  ]);
  const leaf = (id: string) => el('li', { class: 'st-row', id }, [head(id)]);
  const tree = el('div', { class: 'schema-tree', 'data-schema-tree': '' }, [
    el('div', { class: 'st-toolbar', hidden: '' }, [
      el('button', { 'data-st-action': 'expand' }),
      el('button', { 'data-st-action': 'collapse' }),
    ]),
    el('ul', {}, [leaf('p-kind'), branch('p-value', [branch('p-value.position', [leaf('p-value.position.latitude')])])]),
  ]);
  // A closed details element of the page that is not part of the tree, with an element that an address can name.
  const outside = el('details', {}, [el('h2', { id: 'properties' })]);
  const body = el('body', {}, [outside, tree]);
  const windowListeners = new Map<string, (() => void)[]>();
  const location = { hash };
  const context = {
    document: {
      querySelectorAll: (selector: string) => body.querySelectorAll(selector),
      getElementById: (id: string) => body.descendants().find(item => item.id === id) ?? null,
    },
    location,
    addEventListener: (type: string, listener: () => void) => windowListeners.set(type, [...(windowListeners.get(type) ?? []), listener]),
    decodeURIComponent,
    Math,
  };
  vm.runInNewContext(readFileSync(fileURLToPath(new URL('../public/property-tree.js', import.meta.url)), 'utf8'), context);
  const byId = (id: string) => {
    const found = context.document.getElementById(id);
    if (found === null) assert.fail(`no element has the id ${id}`);
    return found;
  };
  const details = (id: string) => byId(id).children.find(child => child.tag === 'details') ?? assert.fail(`${id} does not open`);
  return {
    tree,
    byId,
    details,
    head: (id: string) => byId(id).children[0],
    toolbar: tree.children[0],
    allDetails: () => tree.querySelectorAll('details'),
    outside,
    window: (type: string) => { for (const listener of windowListeners.get(type) ?? []) listener(); },
    location,
  };
}

/** A press and a release at the same place, on a part of the head. */
function click(target: El, more: Partial<FakeEvent> = {}) {
  target.fire('pointerdown', more);
  target.fire('click', more);
}

test('the script shows the toolbar and marks the tree as ready', () => {
  const p = page();
  assert.equal(p.toolbar.hidden, false);
  assert.equal(p.tree.dataset.stReady, '');
});

test('a click on the head of a row that opens toggles that row and no other row', () => {
  const p = page();
  const name = p.head('p-value').children[0];
  click(name);
  assert.equal(p.details('p-value').open, true);
  assert.equal(p.details('p-value.position').open, false);
  click(p.head('p-value.position'));
  assert.equal(p.details('p-value.position').open, true);
  assert.equal(p.details('p-value').open, true, 'the click on a nested head does not reach the row above it');
  click(name);
  assert.equal(p.details('p-value').open, false);
  assert.equal(p.details('p-value.position').open, true);
});

test('a click on a link, on the description or on a row that does not open toggles nothing', () => {
  const p = page();
  const [, type] = p.head('p-value').children;
  for (const target of [type.children[0], type.children[1], p.byId('p-value').children[1], p.head('p-kind')]) {
    click(target);
    assert.deepEqual(p.allDetails().map(d => d.open), [false, false]);
  }
});

test('a drag over the name does not toggle the row, and the click after it does', () => {
  const p = page();
  const name = p.head('p-value').children[0];
  name.fire('pointerdown', { clientX: 100, clientY: 50 });
  name.fire('click', { clientX: 140, clientY: 50 });
  assert.equal(p.details('p-value').open, false);
  // A small move of the hand is still a click.
  name.fire('pointerdown', { clientX: 100, clientY: 50 });
  name.fire('click', { clientX: 102, clientY: 51 });
  assert.equal(p.details('p-value').open, true);
});

test('a double click leaves the row as it was, and a third click changes nothing', () => {
  const p = page();
  const name = p.head('p-value').children[0];
  click(name, { detail: 1 });
  click(name, { detail: 2 });
  assert.equal(p.details('p-value').open, false);
  click(name, { detail: 3 });
  assert.equal(p.details('p-value').open, false);
  // The next single click works at once.
  click(name, { detail: 1 });
  assert.equal(p.details('p-value').open, true);
});

test('the buttons open and close every row of the tree', () => {
  const p = page();
  const [expand, collapse] = p.toolbar.children;
  expand.fire('click');
  assert.deepEqual(p.allDetails().map(d => d.open), [true, true]);
  collapse.fire('click');
  assert.deepEqual(p.allDetails().map(d => d.open), [false, false]);
  p.toolbar.fire('click');
  assert.deepEqual(p.allDetails().map(d => d.open), [false, false]);
});

test('an address that names a nested row opens the rows above it and goes to the row', () => {
  const p = page('#p-value.position.latitude');
  assert.deepEqual(p.allDetails().map(d => d.open), [true, true]);
  assert.equal(p.byId('p-value.position.latitude').scrolled, 1);
  // A row that opens is itself not opened: the address names the row, not what is under it.
  const q = page('#p-value');
  assert.deepEqual(q.allDetails().map(d => d.open), [false, false]);
  assert.equal(q.byId('p-value').scrolled, 0);
  q.location.hash = '#p-value.position';
  q.window('hashchange');
  assert.deepEqual(q.allDetails().map(d => d.open), [true, false]);
});

test('an address that names no row, an element outside the tree, or that cannot be decoded changes nothing', () => {
  for (const hash of ['', '#nothing', '#properties', '#%E0%A4%A']) {
    const p = page(hash);
    assert.deepEqual(p.allDetails().map(d => d.open), [false, false], hash);
    assert.equal(p.outside.open, false, hash);
  }
});

test('a print opens every row and puts each row back after it', () => {
  const p = page();
  p.details('p-value').open = true;
  p.window('beforeprint');
  assert.deepEqual(p.allDetails().map(d => d.open), [true, true]);
  // A second start without an end must not save the open state as the state to restore.
  p.window('beforeprint');
  p.window('afterprint');
  assert.deepEqual(p.allDetails().map(d => d.open), [true, false]);
  p.window('afterprint');
  assert.deepEqual(p.allDetails().map(d => d.open), [true, false]);
});
