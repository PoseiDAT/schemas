import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { escapeCell, renderIndex, renderPage } from './render.ts';
import { loadSchemas } from './schemas.ts';
import { renderTree } from './tree-html.ts';
import type { PageModel } from './types.ts';

const dir = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const models = buildPageModels(loadSchemas(dir('schemas')), loadNotes(dir('notes')), loadExamples(dir('examples')));
const [base, thing, color] = models;

test('escapeCell keeps a table cell on one line and free of markup', () => {
  assert.equal(escapeCell('a | b'), 'a \\| b');
  assert.equal(escapeCell('x <y> z'), 'x &lt;y&gt; z');
  assert.equal(escapeCell('line one\nline two'), 'line one line two');
});

test('renderPage of an object schema', () => {
  const md = renderPage(thing);
  assert.match(md, /^---\ntitle: "Thing"\n/);
  assert.match(md, /\ndescription: "A thing that has a kind, a color and tags\."\n/);
  assert.match(md, /\neditUrl: false\n/);
  assert.match(md, /\[https:\/\/poseidat\.org\/schema\/entry\/thing\.json\]\(\/schema\/entry\/thing\.json\)/);
  assert.ok(md.includes('\n\nExtends: [Base](/reference/core/base/) ([inherited properties](#inherited-core-base))\n\n'));
  assert.ok(md.includes('<li class="st-group" id="inherited-core-base">'));
  assert.match(md, /## Example: minimal\n\n`{3}json\n/);
  assert.match(md, /## Notes\n/);
  assert.ok(md.indexOf('## Properties') < md.indexOf('## Example: minimal'));
  assert.ok(md.indexOf('## Example: minimal') < md.indexOf('## Notes'));
  assert.doesNotMatch(md, /## Codes/);
  assert.doesNotMatch(md, /\| Name \| Type \|/);
  assert.doesNotMatch(md, /## Inherited from/);
});

test('renderPage puts the tree of properties under the heading Properties, as one block', () => {
  const md = renderPage(thing);
  const tree = renderTree(thing.view);
  assert.ok(md.includes(`\n\n## Properties\n\n${tree}\n\n## Example: minimal\n`));
  // The own rows, the inherited rows and the notes about the object are all in the tree.
  assert.ok(tree.includes('id="p-kind"'));
  assert.ok(tree.includes('Inherited from <a href="/reference/core/base/">Base</a>'));
  assert.ok(tree.includes('Exactly one of these must be present: <code>color</code> or <code>tags</code>.'));
  assert.ok(tree.includes('Additional properties are not allowed.'));
  assert.equal(md.split('Additional properties are').length - 1, 1);
});

test('renderPage of an enum schema', () => {
  const md = renderPage(color);
  assert.match(md, /\| Code \| Meaning \|/);
  assert.match(md, /\| `RED` \| Red \|/);
  assert.match(md, /\| `GRN` \| {2}\|/);
  assert.match(md, /## Used by\n\n- \[Thing\]\(\/reference\/entry\/thing\/\)/);
  assert.doesNotMatch(md, /Additional properties/);
});

test('renderPage links to the inherited properties only if the tree shows them', () => {
  const groups = [thing.view.groups[0], { ...thing.view.groups[1], rows: [] }];
  const md = renderPage({ ...thing, view: { ...thing.view, groups } });
  assert.ok(md.includes('\n\nExtends: [Base](/reference/core/base/)\n\n'));
  assert.doesNotMatch(md, /inherited-core-base/);
});

test('renderPage names the schema if the tree fails', () => {
  const twice = [thing.view.groups[0].rows[0], thing.view.groups[0].rows[0]];
  const view = { ...thing.view, groups: [{ from: null, rows: twice }] };
  assert.throws(() => renderPage({ ...thing, view }), /^Error: entry\/thing\.json: The tree of properties has the id "p-kind" two times/);
});

test('renderPage leaves out empty sections and the description line', () => {
  const md = renderPage(base);
  assert.doesNotMatch(md, /Extends:/);
  assert.doesNotMatch(md, /## Example/);
  assert.doesNotMatch(md, /## Notes/);
  assert.doesNotMatch(md, /Exactly one of/);
  const bare: PageModel = { ...base, description: '' };
  assert.doesNotMatch(renderPage(bare), /\ndescription:/);
});

test('renderPage shows the description as one paragraph before the Schema line', () => {
  const md = renderPage(thing);
  assert.ok(md.includes('editUrl: false\n---\n\nA thing that has a kind, a color and tags.\n\nSchema: ['));
  const bare = renderPage({ ...base, description: '' });
  assert.ok(bare.includes('editUrl: false\n---\n\nSchema: ['));
});

test('renderPage escapes the description paragraph and keeps it one block', () => {
  const md = renderPage({ ...base, description: 'Use <b> or `<c>` | d\n\n# not a heading\r\nend' });
  assert.ok(md.includes('---\n\nUse &lt;b&gt; or `<c>` | d # not a heading end\n\nSchema: ['));
});

test('renderPage names required names without a property in the tree', () => {
  const withMissing = (names: string[]) => renderPage({ ...thing, view: { ...thing.view, requiredWithoutProperty: names } });
  const one = withMissing(['data']);
  const sentence = 'Also required: <code>data</code>. The schema defines no property with this name.';
  assert.ok(one.includes(sentence));
  assert.ok(one.indexOf('## Properties') < one.indexOf(sentence));
  assert.ok(one.indexOf(sentence) < one.indexOf('## Example: minimal'));
  assert.ok(withMissing(['data', 'zz']).includes('The schema defines no property with these names.'));
  assert.doesNotMatch(renderPage(thing), /Also required/);
});

test('renderPage keeps the Markdown of the page intact around a hostile description of a property', () => {
  const view = {
    ...base.view,
    groups: [{ from: null, rows: [{ ...base.view.groups[0].rows[0], description: 'a | b <c>\n\n## not a heading' }] }],
  };
  const md = renderPage({ ...base, view });
  assert.ok(md.includes('<div class="st-desc">a | b &lt;c&gt; ## not a heading</div>'));
  assert.doesNotMatch(md, /^## not a heading/m);
  assert.doesNotMatch(md, /<c>/);
});

test('renderIndex lists every schema under Entries, Core and Enums', () => {
  const md = renderIndex(models);
  assert.match(md, /^---\ntitle: "Reference"\n/);
  assert.match(md, /\n## Entries\n\n- \[Thing\]\(\/reference\/entry\/thing\/\)/);
  assert.match(md, /\n## Core\n\n- \[Base\]\(\/reference\/core\/base\/\)/);
  assert.match(md, /\n## Enums\n\n- \[Color\]\(\/reference\/enum\/color\/\)/);
});

test('renderIndex points to the Journal API part before the schema lists', () => {
  const md = renderIndex(models);
  const sentence = 'The rules for a service that stores journals are in [Journal API](/journal-api/).';
  assert.ok(md.includes(`\n\n${sentence}\n\n## `), md);
});

test('renderIndex fails for a schema outside entry, core and enum and names the file', () => {
  assert.throws(() => renderIndex([...models, { ...base, slug: 'extra/x' }]), /extra\/x\.json.*"extra"/);
});

test('escapeCell keeps code spans free of entities but still escapes the pipe', () => {
  assert.equal(escapeCell('`"<a|b>"` and <b>'), '`"<a\\|b>"` and &lt;b&gt;');
  assert.equal(escapeCell('pattern `^(?<x>.)$`, a > b'), 'pattern `^(?<x>.)$`, a &gt; b');
});

test('renderPage keeps code spans in the code cells of an enum intact', () => {
  const e = renderPage({ ...color, codes: [{ code: '<A|B>', meaning: 'm <x>' }] });
  assert.ok(e.includes('| `<A\\|B>` | m &lt;x&gt; |'));
});
