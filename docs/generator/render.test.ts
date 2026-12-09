import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { escapeCell, renderIndex, renderPage } from './render.ts';
import { loadSchemas } from './schemas.ts';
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
  assert.match(md, /Extends: \[Base\]\(\/reference\/core\/base\/\)/);
  assert.match(md, /\| Name \| Type \| Required \| Description \|/);
  assert.match(md, /\| `kind` \| `"thing"` \| yes \|/);
  assert.match(md, /## Inherited from Base/);
  assert.match(md, /Exactly one of these must be present: `color`, or `tags`\./);
  assert.match(md, /Additional properties are not allowed\./);
  assert.match(md, /## Example: minimal\n\n`{3}json\n/);
  assert.match(md, /## Notes\n/);
  assert.ok(md.indexOf('## Properties') < md.indexOf('## Inherited from Base'));
  assert.ok(md.indexOf('## Inherited from Base') < md.indexOf('Exactly one of'));
  assert.ok(md.indexOf('Additional properties') < md.indexOf('## Example: minimal'));
  assert.ok(md.indexOf('## Example: minimal') < md.indexOf('## Notes'));
  assert.doesNotMatch(md, /## Codes/);
});

test('renderPage of an enum schema', () => {
  const md = renderPage(color);
  assert.match(md, /\| Code \| Meaning \|/);
  assert.match(md, /\| `RED` \| Red \|/);
  assert.match(md, /\| `GRN` \| {2}\|/);
  assert.match(md, /## Used by\n\n- \[Thing\]\(\/reference\/entry\/thing\/\)/);
  assert.doesNotMatch(md, /Additional properties/);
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

test('renderPage names required names without a property after the properties table', () => {
  const one = renderPage({ ...thing, requiredWithoutProperty: ['data'] });
  const sentence = 'Also required: `data`. The schema defines no property with this name.';
  assert.ok(one.includes('\n\n' + sentence + '\n\n'));
  assert.ok(one.indexOf('## Properties') < one.indexOf(sentence));
  assert.ok(one.indexOf(sentence) < one.indexOf('## Inherited from Base'));
  const two = renderPage({ ...thing, requiredWithoutProperty: ['data', 'zz'] });
  assert.ok(two.includes('Also required: `data`, `zz`. The schema defines no property with these names.'));
  assert.doesNotMatch(renderPage(thing), /Also required/);
});

test('renderPage joins the properties of an alternative with "and"', () => {
  const md = renderPage({ ...thing, alternatives: [['a', 'b'], ['c']] });
  assert.match(md, /Exactly one of these must be present: `a` and `b`, or `c`\./);
});

test('renderPage escapes table cells', () => {
  const md = renderPage({ ...base, properties: [{ name: 'x', type: 'string', required: false, description: 'a | b <c>\nd' }] });
  assert.match(md, /\| `x` \| string \| no \| a \\\| b &lt;c&gt; d \|/);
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

test('renderPage keeps code spans in type, name and code cells intact', () => {
  const md = renderPage({
    ...base,
    properties: [{ name: 'a<b', type: '`"<a|b>"`', required: true, description: 'Default: `"x>y"`. See <z>.' }],
  });
  assert.ok(md.includes('| `a<b` | `"<a\\|b>"` | yes | Default: `"x>y"`. See &lt;z&gt;. |'));
  const e = renderPage({ ...color, codes: [{ code: '<A|B>', meaning: 'm <x>' }] });
  assert.ok(e.includes('| `<A\\|B>` | m &lt;x&gt; |'));
});
