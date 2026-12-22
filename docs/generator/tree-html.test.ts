import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { loadSchemas } from './schemas.ts';
import { assertBalanced, assertTreeBlock, idsOf, textOf } from './tree-checks.ts';
import { escapeHtml, groupId, renderTree, rowId } from './tree-html.ts';
import type { Code, ObjectView, TreeRow } from './types.ts';

const dir = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const models = buildPageModels(loadSchemas(dir('schemas')), loadNotes(dir('notes')), loadExamples(dir('examples')));
const [base, thing] = models;

const row = (name: string, more: Partial<TreeRow> = {}): TreeRow => ({
  name, type: [{ text: 'string' }], required: false, choice: false, description: '', facts: [], child: null, ...more,
});
const view = (rows: TreeRow[], more: Partial<ObjectView> = {}): ObjectView => ({
  groups: [{ from: null, rows }], alternatives: [], additionalProperties: true, requiredWithoutProperty: [], ...more,
});
const objectChild = (rows: TreeRow[], more: Partial<ObjectView> = {}): TreeRow['child'] =>
  ({ kind: 'object', link: { title: 'P', slug: 'core/p' }, view: view(rows, more) });
const codesChild = (codes: Code[], listed = false): TreeRow['child'] =>
  ({ kind: 'codes', link: { title: 'E', slug: 'enum/e' }, codes, listed });
const anchor = (id: string, name: string) =>
  `<a class="st-anchor" href="#${id}" aria-label="Link to the property ${name}" data-pagefind-ignore>&nbsp;#</a>`;

/** A tree with every form that renderTree can write, for the checks against the stylesheet and the script. */
const everyForm = (): string => renderTree(view([], {
  groups: [
    {
      from: null,
      rows: [
        row('a', { required: true, description: 'D', facts: [{ label: 'Default', values: ['x'], code: true }] }),
        row('b', { choice: true, child: objectChild([row('c')]) }),
        row('d', { child: codesChild([{ code: 'A', meaning: 'The first' }, { code: 'B', meaning: '' }]) }),
        row('e', { child: codesChild([{ code: 'A', meaning: 'The first' }, { code: 'B', meaning: '' }, { code: 'C', meaning: '' }]) }),
      ],
    },
    { from: { title: 'Base', slug: 'core/base' }, rows: [row('id')] },
  ],
  alternatives: [['b'], ['x']],
}));

test('renderTree gives one HTML block that Markdown passes through', () => {
  for (const model of [base, thing]) assertTreeBlock(renderTree(model.view), model.slug);
});

test('renderTree of the fixture thing shows its rows, its marks, its inherited rows and its notes', () => {
  const html = renderTree(thing.view);
  assert.deepEqual(idsOf(html), ['p-kind', 'p-color', 'p-tags', 'inherited-core-base', 'p-id', 'p-note']);
  assert.ok(html.includes(`<code class="st-name">kind</code> <span class="st-type">string${anchor('p-kind', 'kind')}</span>`));
  assert.ok(html.includes(' <span class="st-flag st-required">required</span></div>'));
  assert.equal(html.split('<span class="st-flag st-choice">one of</span>').length - 1, 2);
  assert.ok(html.includes('<span class="st-fact-label">Allowed value:</span> <span class="st-fact-values"><code>thing</code></span>'));
  assert.ok(html.includes('<span class="st-type">string · <a href="/reference/enum/color/">Color</a><a class="st-anchor"'));
  assert.ok(html.includes('<span class="st-type">array of string<a'));
  assert.ok(html.includes('<span class="st-fact-label">Items:</span> <span class="st-fact-values">unique, at least 1</span>'));
  assert.ok(html.includes('<span class="st-type">string&lt;uuid&gt;<a'));
  assert.ok(html.includes('<li class="st-group" id="inherited-core-base">Inherited from <a href="/reference/core/base/">Base</a></li>'));
  assert.ok(html.includes('<p class="st-note">Exactly one of these must be present: <code>color</code> or <code>tags</code>.</p>'));
  assert.ok(html.includes('<p class="st-note">Additional properties are not allowed.</p>'));
  assert.ok(html.indexOf('Exactly one of') < html.indexOf('id="p-kind"'));
  assert.ok(html.indexOf('id="p-tags"') < html.indexOf('Inherited from'));
  assert.ok(html.indexOf('id="p-note"') < html.indexOf('Additional properties'));
});

test('the text of a row reads well without the stylesheet: a space or a colon is between every two parts', () => {
  const html = renderTree(view([row('kind', {
    required: true,
    description: 'The kind of thing.',
    facts: [
      { label: 'Allowed values', values: ['a', 'b'], code: true },
      { label: 'Default', values: ['a'], code: true },
      { label: 'Length', values: ['exactly 1 character'], code: false },
    ],
    child: codesChild([{ code: 'a', meaning: 'First' }, { code: 'b', meaning: 'Second' }], true),
  })]));
  assert.equal(textOf(html), 'Expand all Collapse all kind string # required The kind of thing. '
    + 'Allowed values: a b Default: a Length: exactly 1 character Codes of kind a First b Second Additional properties are allowed.');
  assert.equal(textOf(renderTree(thing.view)).includes('color string · Color # one of The color of the thing Allowed values: RED GRN'), true);
});

test('the link to a row starts with a no-break space, so the head of the row ends with a word', () => {
  // The search of the site leaves the link out. The text that it keeps then ends with the type or the mark.
  const html = renderTree(view([row('plain'), row('marked', { required: true })]));
  const searched = html.replace(/<a class="st-anchor"[^>]*>.*?<\/a>/g, '');
  assert.ok(searched.includes('<code class="st-name">plain</code> <span class="st-type">string</span></div>'));
  assert.ok(searched.includes('<span class="st-type">string</span> <span class="st-flag st-required">required</span></div>'));
});

test('a row with a child has a details element with a short summary, and the toolbar shows only if a row opens', () => {
  const html = renderTree(thing.view);
  assert.match(html, /<li class="st-row st-branch" id="p-color">\n<div class="st-head">[^\n]*\n<div class="st-desc">[^\n]*\n<div class="st-facts">[^\n]*\n<details data-pagefind-ignore>\n<summary><span class="st-sr">Codes of color<\/span><\/summary>\n<div class="st-children">\n/);
  assert.match(html, /<li class="st-row" id="p-kind">\n<div class="st-head">/);
  assert.ok(html.includes('<div class="st-toolbar" hidden data-pagefind-ignore><button type="button" data-st-action="expand">Expand all</button> '
    + '<button type="button" data-st-action="collapse">Collapse all</button></div>'));
  assert.doesNotMatch(renderTree(base.view), /st-toolbar|<details/);
  assert.ok(renderTree(base.view).includes('<p class="st-note">Additional properties are allowed.</p>'));
  const object = renderTree(view([row('value', { child: objectChild([row('x')]) })]));
  assert.ok(object.includes('<summary><span class="st-sr">Properties of value</span></summary>'));
});

test('the codes of an enum show with their meanings if at least half of them have one', () => {
  const codes = (list: Code[], listed = false) => renderTree(view([row('c', { child: codesChild(list, listed) })]));
  const half = codes([{ code: 'A', meaning: 'The first' }, { code: 'B', meaning: '' }]);
  assert.ok(half.includes('<dl class="st-codes">\n<div><dt><code>A</code></dt> <dd>The first</dd></div>\n<div><dt><code>B</code></dt> <dd></dd></div>\n</dl>'));
  assert.doesNotMatch(half, /st-chips/);

  const without = codes([{ code: 'A', meaning: '' }, { code: 'B', meaning: '' }]);
  assert.ok(without.includes('<p class="st-chips"><code>A</code> <code>B</code></p>'));
  assert.doesNotMatch(without, /st-codes/);

  // Fewer than half: the codes side by side, and a line only for a code with a meaning.
  const few = codes([{ code: 'A', meaning: '' }, { code: 'B', meaning: 'The second' }, { code: 'C', meaning: '' }]);
  assert.ok(few.includes('<p class="st-chips"><code>A</code> <code>B</code> <code>C</code></p>\n'
    + '<dl class="st-codes">\n<div><dt><code>B</code></dt> <dd>The second</dd></div>\n</dl>'));

  // The row already lists the codes: the open part does not repeat them without a meaning.
  const listed = codes([{ code: 'A', meaning: '' }, { code: 'B', meaning: 'The second' }, { code: 'C', meaning: '' }], true);
  assert.doesNotMatch(listed, /st-chips/);
  assert.ok(listed.includes('<div class="st-children">\n<dl class="st-codes">\n<div><dt><code>B</code></dt> <dd>The second</dd></div>\n</dl>\n</div>'));
  // Also if half of them have a meaning: the codes without one are already in the row.
  const listedHalf = codes([{ code: 'A', meaning: 'The first' }, { code: 'B', meaning: '' }], true);
  assert.ok(listedHalf.includes('<div class="st-children">\n<dl class="st-codes">\n<div><dt><code>A</code></dt> <dd>The first</dd></div>\n</dl>\n</div>'));
  for (const html of [half, without, few, listed, listedHalf]) assertTreeBlock(html);
});

test('the id of a nested row is the path of names, so the same schema can open two times on a page', () => {
  assert.equal(rowId(['value', 'position', 'latitude']), 'p-value.position.latitude');
  const child = () => objectChild([row('lat')]);
  const html = renderTree(view([row('from', { child: child() }), row('to', { child: child() })]));
  assert.deepEqual(idsOf(html), ['p-from', 'p-from.lat', 'p-to', 'p-to.lat']);
  assert.ok(html.includes(anchor('p-to.lat', 'lat')));
  assert.match(html, /<details data-pagefind-ignore>\n<summary>[^\n]*<\/summary>\n<div class="st-children">\n<ul class="st-rows">\n<li class="st-row" id="p-from.lat">/);
  assertTreeBlock(html);
});

test('a name with a character that is not plain cannot look like a path, and its id needs no encoding', () => {
  assert.equal(rowId(['a.b']), 'p-a~2e~b');
  assert.notEqual(rowId(['a.b']), rowId(['a', 'b']));
  assert.equal(rowId(['my  name', '$x']), 'p-my~20~~20~name.~24~x');
  assert.equal(groupId('core/base-entry'), 'inherited-core-base-entry');
  const html = renderTree(view([row('a.b'), row('a', { child: objectChild([row('b')]) })]));
  assert.deepEqual(idsOf(html), ['p-a~2e~b', 'p-a', 'p-a.b']);
  assertTreeBlock(html);
});

test('renderTree fails if two rows get the same id, and names both', () => {
  assert.throws(() => renderTree(view([row('same'), row('same')])), /"p-same" two times: for the property same and for the property same/);
  const twice = { from: { title: 'Base', slug: 'core/base' }, rows: [row('id')] };
  assert.throws(
    () => renderTree(view([], { groups: [twice, { ...twice, rows: [row('other')] }] })),
    /"inherited-core-base" two times/,
  );
  assert.throws(
    () => renderTree(view([row('p', { child: objectChild([row('x'), row('x')]) })])),
    /"p-p\.x" two times: for the property p > x and for the property p > x/,
  );
});

test('only the label of the page itself has an id, so an extended schema can open under two rows', () => {
  const inherits = (): TreeRow['child'] => ({
    kind: 'object',
    link: { title: 'P', slug: 'core/p' },
    view: view([], { groups: [{ from: null, rows: [row('own')] }, { from: { title: 'Base', slug: 'core/base' }, rows: [row('id')] }] }),
  });
  const html = renderTree(view([row('one', { child: inherits() }), row('two', { child: inherits() })]));
  assert.equal(html.split('<li class="st-group">Inherited from').length - 1, 2);
  assert.doesNotMatch(html, /id="inherited-/);
  assertTreeBlock(html);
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
  assert.ok(html.includes('id="p-a~3c~b"'));
  assert.ok(html.includes('href="#p-a~3c~b"'));
  assert.ok(html.includes('aria-label="Link to the property a&lt;b"'));
  assert.ok(html.includes('<code class="st-name">a&lt;b</code>'));
  assert.ok(html.includes('<span class="st-type">x&lt;y&gt; · <a href="/reference/core/t/">T &amp; &quot;U&quot;</a><a class="st-anchor"'));
  assert.ok(html.includes('<div class="st-desc">Use &lt;b&gt; &amp; &quot;c&quot; # not a heading not code</div>'));
  assert.ok(html.includes('<code>^&lt;a&gt;&amp;$</code>'));
  assert.ok(html.includes('<span class="st-fact-values">1 &lt; 2</span>'));
  assert.ok(html.includes('<code>&lt;x&gt;</code>'));
  assert.ok(html.includes('<code>&lt;y&gt;</code>'));
  assert.doesNotMatch(html, /<b>|<y>|<x>/);
  assertTreeBlock(html);
});

test('a literal value keeps its spaces, and a line break in it shows as \\n', () => {
  const html = renderTree(view([row('my  name', {
    facts: [
      { label: 'Pattern', values: ['^[A-Z]{2}  [0-9]+$'], code: true },
      { label: 'Default', values: [' x ', 'a\n\nb\r\nc'], code: true },
    ],
    child: codesChild([{ code: 'A  B', meaning: '' }]),
  })], { alternatives: [['p  q'], ['r']], requiredWithoutProperty: ['s  t'] }));
  assert.ok(html.includes('<code class="st-name">my  name</code>'));
  assert.ok(html.includes('<code>^[A-Z]{2}  [0-9]+$</code>'));
  assert.ok(html.includes('<code> x </code> <code>a\\n\\nb\\nc</code>'));
  assert.ok(html.includes('<p class="st-chips"><code>A  B</code></p>'));
  assert.ok(html.includes('<code>p  q</code> or <code>r</code>'));
  assert.ok(html.includes('Also required: <code>s  t</code>.'));
  assertTreeBlock(html);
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

test('the search of the site does not index the toolbar, the links to rows and what is under an open row', () => {
  const html = renderTree(view([row('a'), row('b', { child: objectChild([row('c', { child: objectChild([row('d')]) })]) })]));
  // Every details, every link to a row and the toolbar: 2 + 4 + 1.
  assert.equal(html.split('data-pagefind-ignore').length - 1, 7);
  assert.equal(html.split('<details data-pagefind-ignore>').length, html.split('<details').length);
  assert.equal(html.split('<a class="st-anchor"').length - 1, 4);
  assert.doesNotMatch(html, /<a class="st-anchor"(?![^>]* data-pagefind-ignore>)/);
  assert.ok(html.includes('<div class="st-toolbar" hidden data-pagefind-ignore>'));
});

test('every object says its rule about additional properties, the page itself and each object under an open row', () => {
  const html = renderTree(view([
    row('open', { child: objectChild([row('x')], { additionalProperties: true }) }),
    row('closed', { child: objectChild([row('y')], { additionalProperties: false }) }),
    row('empty', { child: objectChild([], { additionalProperties: false }) }),
  ]));
  assert.equal(html.split('Additional properties are allowed.').length - 1, 2);
  assert.equal(html.split('Additional properties are not allowed.').length - 1, 2);
  assert.ok(html.indexOf('id="p-open.x"') < html.indexOf('Additional properties are allowed.'));
  assert.ok(html.indexOf('Additional properties are allowed.') < html.indexOf('id="p-closed"'));
  // An object without properties still opens, to say its rule.
  assert.match(html, /<summary><span class="st-sr">Properties of empty<\/span><\/summary>\n<div class="st-children">\n<p class="st-note">Additional properties are not allowed\.<\/p>\n<\/div>/);
  assertTreeBlock(html);
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const classesOf = (source: string) => new Set([...source.matchAll(/\.((?:st|schema)-[a-z-]+)/g)].map(match => match[1]));

test('the stylesheet has a rule for every class of the tree, and no rule for a class that the tree does not have', () => {
  const html = everyForm();
  const inHtml = new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap(match => match[1].split(' ')).filter(name => name !== 'not-content'));
  const inCss = classesOf(read('../src/styles/schema-tree.css'));
  assert.deepEqual([...inHtml].filter(name => !inCss.has(name)), [], 'classes of the tree without a rule');
  assert.deepEqual([...inCss].filter(name => !inHtml.has(name)), [], 'rules for a class that the tree does not have');
});

test('every class and attribute that the script looks for is in the tree', () => {
  const html = everyForm();
  const script = read('../public/property-tree.js');
  const selectors = [...script.matchAll(/(?:querySelector|querySelectorAll|closest)\(\s*'([^']+)'/g)].map(match => match[1]);
  assert.ok(selectors.length >= 5, 'the test found the selectors of the script');
  const classes = selectors.flatMap(selector => [...classesOf(selector)]);
  const attributes = selectors.flatMap(selector => [...selector.matchAll(/\[([a-z-]+)\]/g)].map(match => match[1]));
  assert.ok(classes.includes('st-head') && attributes.includes('data-schema-tree'));
  for (const name of classes) assert.match(html, new RegExp(`class="[^"]*\\b${name}\\b`), `no element has the class ${name}`);
  for (const name of attributes) assert.match(html, new RegExp(` ${name}[ =>]`), `no element has the attribute ${name}`);
  for (const match of script.matchAll(/classList\.contains\('([^']+)'\)/g)) {
    assert.match(html, new RegExp(`class="[^"]*\\b${match[1]}\\b`), `no element has the class ${match[1]}`);
  }
  // The stylesheet waits for the mark that the script sets.
  assert.ok(script.includes('dataset.stReady'));
  assert.ok(read('../src/styles/schema-tree.css').includes('[data-st-ready]'));
});
