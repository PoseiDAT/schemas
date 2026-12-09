import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { loadSchemas } from './schemas.ts';
import { escapeHtml, renderTree, rowId } from './tree-html.ts';
import type { ObjectView, TreeRow } from './types.ts';

const dir = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const models = buildPageModels(loadSchemas(dir('schemas')), loadNotes(dir('notes')), loadExamples(dir('examples')));
const [base, thing] = models;

const row = (name: string, more: Partial<TreeRow> = {}): TreeRow => ({
  name, type: [{ text: 'string' }], required: false, choice: false, description: '', facts: [], child: null, ...more,
});
const view = (rows: TreeRow[], more: Partial<ObjectView> = {}): ObjectView => ({
  groups: [{ from: null, rows }], alternatives: [], additionalProperties: true, requiredWithoutProperty: [], ...more,
});

/** Fails if a tag closes another tag than the one that is open, or if a tag stays open. */
function assertBalanced(html: string): void {
  const open: string[] = [];
  for (const match of html.matchAll(/<(\/?)([a-z0-9]+)(?:\s[^>]*)?>/g)) {
    const [, slash, name] = match;
    if (slash === '') open.push(name);
    else assert.equal(open.pop(), name, `</${name}> closes another tag near index ${match.index}`);
  }
  assert.deepEqual(open, []);
}

const idsOf = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map(match => match[1]);

test('renderTree gives one HTML block that Markdown passes through', () => {
  for (const model of [base, thing]) {
    const html = renderTree(model.view);
    assert.match(html, /^<div class="schema-tree not-content" data-schema-tree>\n/);
    assert.match(html, /\n<\/div>$/);
    assert.doesNotMatch(html, /\n\s*\n/, 'a blank line ends an HTML block in Markdown');
    for (const line of html.split('\n')) assert.match(line, /^</, `the line does not start with a tag: ${line}`);
    assertBalanced(html);
    const ids = idsOf(html);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('renderTree of the fixture thing shows its rows, its marks, its inherited rows and its notes', () => {
  const html = renderTree(thing.view);
  assert.deepEqual(idsOf(html), ['p-kind', 'p-color', 'p-tags', 'p-id', 'p-note']);
  assert.ok(html.includes('<code class="st-name">kind</code> <span class="st-type">string</span>'));
  assert.ok(html.includes('<span class="st-flag st-required">required</span>'));
  assert.equal(html.split('<span class="st-flag st-choice">one of</span>').length - 1, 2);
  assert.ok(html.includes('<span class="st-fact-label">Allowed value</span> <span class="st-fact-values"><code>thing</code></span>'));
  assert.ok(html.includes('<span class="st-type">string · <a href="/reference/enum/color/">Color</a></span>'));
  assert.ok(html.includes('<span class="st-type">array of string</span>'));
  assert.ok(html.includes('<span class="st-fact-label">Items</span> <span class="st-fact-values">unique, at least 1</span>'));
  assert.ok(html.includes('<span class="st-type">string&lt;uuid&gt;</span>'));
  assert.ok(html.includes('<li class="st-group">Inherited from <a href="/reference/core/base/">Base</a></li>'));
  assert.ok(html.includes('<p class="st-note">Exactly one of these must be present: <code>color</code> or <code>tags</code>.</p>'));
  assert.ok(html.includes('<p class="st-note">Additional properties are not allowed.</p>'));
  assert.ok(html.indexOf('Exactly one of') < html.indexOf('id="p-kind"'));
  assert.ok(html.indexOf('id="p-tags"') < html.indexOf('Inherited from'));
  assert.ok(html.indexOf('id="p-note"') < html.indexOf('Additional properties'));
});

test('a row with a child is a details element, and the toolbar shows only if a row opens', () => {
  const html = renderTree(thing.view);
  assert.match(html, /<li class="st-row st-branch" id="p-color">\n<details>\n<summary>\n<span class="st-head">/);
  assert.match(html, /<li class="st-row" id="p-kind">\n<div class="st-head">/);
  assert.ok(html.includes('<div class="st-toolbar" hidden><button type="button" data-st-action="expand">Expand all</button>'
    + '<button type="button" data-st-action="collapse">Collapse all</button></div>'));
  assert.doesNotMatch(renderTree(base.view), /st-toolbar|<details>/);
  assert.ok(renderTree(base.view).includes('<p class="st-note">Additional properties are allowed.</p>'));
});

test('the codes of an enum show with their meanings, or as chips if no code has a meaning', () => {
  const codes = (meaningOfA: string): TreeRow => row('c', {
    child: { kind: 'codes', link: { title: 'E', slug: 'enum/e' }, codes: [{ code: 'A', meaning: meaningOfA }, { code: 'B', meaning: '' }] },
  });
  const withMeaning = renderTree(view([codes('The first')]));
  assert.ok(withMeaning.includes('<dl class="st-codes">\n<div><dt><code>A</code></dt><dd>The first</dd></div>\n<div><dt><code>B</code></dt><dd></dd></div>\n</dl>'));
  const without = renderTree(view([codes('')]));
  assert.ok(without.includes('<p class="st-chips"><code>A</code> <code>B</code></p>'));
  assert.doesNotMatch(without, /st-codes/);
  assertBalanced(withMeaning);
  assertBalanced(without);
});

test('the id of a nested row is the path of names, so the same schema can open two times on a page', () => {
  assert.equal(rowId(['value', 'position', 'latitude']), 'p-value.position.latitude');
  const inner = (): TreeRow => row('lat');
  const child = (): TreeRow['child'] => ({ kind: 'object', link: { title: 'P', slug: 'core/p' }, view: view([inner()]) });
  const html = renderTree(view([row('from', { child: child() }), row('to', { child: child() })]));
  assert.deepEqual(idsOf(html), ['p-from', 'p-from.lat', 'p-to', 'p-to.lat']);
  assert.ok(html.includes('<a class="st-anchor" href="#p-to.lat" aria-label="Link to the property lat">#</a>'));
  assert.match(html, /<details>\n<summary>\n[^\n]*\n<\/summary>\n<div class="st-children" data-pagefind-ignore>\n<ul class="st-rows">\n<li class="st-row" id="p-from.lat">/);
  assertBalanced(html);
});

test('every text of the schema is escaped and stays on one line', () => {
  assert.equal(escapeHtml(`a <b> & "c"`), 'a &lt;b&gt; &amp; &quot;c&quot;');
  const html = renderTree(view([row('a<b', {
    type: [{ text: 'x<y> · ' }, { text: 'T & "U"', slug: 'core/t' }],
    description: 'Use <b> & "c"\n\n# not a heading\r\n    not code',
    facts: [
      { label: 'Pattern', values: ['^<a>&$'], code: true },
      { label: 'Length', values: ['1 < 2'], code: false },
    ],
  })], { alternatives: [['<x>']], requiredWithoutProperty: ['<y>'] }));
  assert.ok(html.includes('id="p-a&lt;b"'));
  assert.ok(html.includes('href="#p-a&lt;b"'));
  assert.ok(html.includes('<code class="st-name">a&lt;b</code>'));
  assert.ok(html.includes('<span class="st-type">x&lt;y&gt; · <a href="/reference/core/t/">T &amp; &quot;U&quot;</a></span>'));
  assert.ok(html.includes('<div class="st-desc">Use &lt;b&gt; &amp; &quot;c&quot; # not a heading not code</div>'));
  assert.ok(html.includes('<code>^&lt;a&gt;&amp;$</code>'));
  assert.ok(html.includes('<span class="st-fact-values">1 &lt; 2</span>'));
  assert.ok(html.includes('<code>&lt;x&gt;</code>'));
  assert.ok(html.includes('<code>&lt;y&gt;</code>'));
  assert.doesNotMatch(html, /\n\s*\n/);
  assert.doesNotMatch(html, /<b>|<y>|<x>/);
  assertBalanced(html);
});

test('the sentence about the choice joins the names of one alternative with "and"', () => {
  const sentence = (alternatives: string[][]) =>
    /<p class="st-note">(Exactly one[^\n]*)<\/p>/.exec(renderTree(view([row('a')], { alternatives })))?.[1];
  assert.equal(sentence([['a'], ['b']]), 'Exactly one of these must be present: <code>a</code> or <code>b</code>.');
  assert.equal(sentence([['a'], ['b'], ['c']]), 'Exactly one of these must be present: <code>a</code>, <code>b</code>, or <code>c</code>.');
  assert.equal(sentence([['a', 'b'], ['c']]), 'Exactly one of these must be present: <code>a</code> and <code>b</code>, or <code>c</code>.');
  assert.equal(sentence([]), undefined);
});

test('the note about required names without a property has a singular and a plural form', () => {
  const note = (missing: string[]) => renderTree(view([row('a')], { requiredWithoutProperty: missing }));
  assert.ok(note(['data']).includes('<p class="st-note">Also required: <code>data</code>. The schema defines no property with this name.</p>'));
  assert.ok(note(['data', 'zz']).includes('Also required: <code>data</code>, <code>zz</code>. The schema defines no property with these names.'));
  assert.doesNotMatch(note([]), /Also required/);
});

test('a row without description and facts has only its head', () => {
  const html = renderTree(view([row('bare')]));
  assert.match(html, /<li class="st-row" id="p-bare">\n<div class="st-head">[^\n]*<\/div>\n<\/li>/);
  assert.doesNotMatch(html, /st-desc|st-facts|st-flag/);
});

test('a row that is required and in the choice shows the mark "required"', () => {
  const html = renderTree(view([row('both', { required: true, choice: true })]));
  assert.ok(html.includes('st-required'));
  assert.doesNotMatch(html, /st-choice/);
});

test('an object without rows shows its notes and no list', () => {
  const html = renderTree({ groups: [{ from: null, rows: [] }], alternatives: [], additionalProperties: false, requiredWithoutProperty: ['data'] });
  assert.doesNotMatch(html, /<ul/);
  assert.ok(html.includes('Also required: <code>data</code>.'));
  assert.ok(html.includes('Additional properties are not allowed.'));
  assertBalanced(html);
});

test('the search of the site does not index what is under an open row', () => {
  const html = renderTree(thing.view);
  assert.equal(html.split('<div class="st-children"').length - 1, 1);
  assert.equal(html.split('<div class="st-children" data-pagefind-ignore>').length - 1, 1);
  assert.ok(html.indexOf('id="p-color"') < html.indexOf('data-pagefind-ignore'));
});

test('under an open row, the note about additional properties shows only the restriction', () => {
  const child = (additionalProperties: boolean): TreeRow['child'] =>
    ({ kind: 'object', link: { title: 'P', slug: 'core/p' }, view: view([row('x')], { additionalProperties }) });
  const html = renderTree(view([row('open', { child: child(true) }), row('closed', { child: child(false) })]));
  // One note for the page itself (allowed), and one for the row with the restriction.
  assert.equal(html.split('Additional properties are allowed.').length - 1, 1);
  assert.equal(html.split('Additional properties are not allowed.').length - 1, 1);
  assert.ok(html.indexOf('id="p-closed.x"') < html.indexOf('Additional properties are not allowed.'));
  assert.ok(html.indexOf('Additional properties are not allowed.') < html.indexOf('Additional properties are allowed.'));
});
