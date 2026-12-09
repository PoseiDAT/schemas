import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { ID_PREFIX, loadSchemas } from './schemas.ts';
import type { JsonObject, Notes, PageModel, SchemaFile, TreeRow } from './types.ts';

const dir = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const files = loadSchemas(dir('schemas'));
const notes = loadNotes(dir('notes'));
const examples = loadExamples(dir('examples'));

function present<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) assert.fail(`Expected ${what} to be present, but it is absent`);
  return value;
}

function schemaFile(slug: string, schema: JsonObject): SchemaFile {
  return { slug, relPath: `${slug}.json`, id: `${ID_PREFIX}${slug}.json`, schema: { title: slug, ...schema } };
}
const NO_NOTES = new Map<string, Notes>();
const NO_EXAMPLES = new Map<string, { name: string; json: string }[]>();

/** The own rows of a page. */
const own = (model: PageModel): TreeRow[] => model.view.groups[0].rows;
/** The rows that a page inherits from its first extended schema. */
const inherited = (model: PageModel) => present(model.view.groups[1], `the inherited group of ${model.slug}`);
const label = (row: TreeRow) => row.type.map(part => part.text).join('');
const rowOf = (rows: TreeRow[], name: string) => present(rows.find(row => row.name === name), `the property ${name}`);
const fact = (row: TreeRow, name: string) => row.facts.find(f => f.label === name);

test('buildPageModels builds the models of the fixtures', () => {
  const models = buildPageModels(files, notes, examples);
  assert.deepEqual(models.map(m => m.slug), files.map(f => f.slug));
  const [base, thing, color] = models;

  assert.equal(thing.kind, 'object');
  assert.equal(thing.title, 'Thing');
  assert.equal(thing.id, 'https://poseidat.org/schema/entry/thing.json');
  assert.deepEqual(thing.extends, [{ title: 'Base', slug: 'core/base' }]);
  assert.deepEqual(inherited(thing).from, { title: 'Base', slug: 'core/base' });
  assert.deepEqual(inherited(thing).rows.map(p => p.name), ['id', 'note']);
  assert.equal(inherited(thing).rows[0].required, true);
  assert.equal(inherited(thing).rows[1].required, false);
  assert.equal(thing.view.additionalProperties, false);
  assert.equal(base.view.additionalProperties, true);
  assert.deepEqual(thing.view.alternatives, [['color'], ['tags']]);
  assert.deepEqual(base.view.groups.length, 1);
  assert.equal(base.view.groups[0].from, null);

  const prop = (n: string) => rowOf(own(thing), n);
  assert.equal(label(prop('kind')), 'string');
  assert.deepEqual(fact(prop('kind'), 'Allowed value'), { label: 'Allowed value', values: ['thing'], code: true });
  assert.deepEqual(prop('color').type, [{ text: 'string · ' }, { text: 'Color', slug: 'enum/color' }]);
  assert.equal(label(prop('tags')), 'array of string');
  assert.deepEqual(fact(prop('tags'), 'Items'), { label: 'Items', values: ['unique', 'at least 1'], code: false });
  assert.equal(label(own(base)[0]), 'string<uuid>');
  assert.equal(prop('kind').required, true);
  assert.equal(prop('color').required, false);
  assert.deepEqual(own(thing).map(p => [p.name, p.choice]), [['kind', false], ['color', true], ['tags', true]]);

  assert.equal(own(thing).some(p => p.name.startsWith('^')), false);

  assert.equal(color.kind, 'enum');
  assert.deepEqual(color.view.groups, []);
  assert.deepEqual(color.codes, [{ code: 'RED', meaning: 'Red' }, { code: 'GRN', meaning: '' }]);
  assert.deepEqual(color.usedBy, [{ title: 'Thing', slug: 'entry/thing' }]);
  assert.deepEqual(base.usedBy, [{ title: 'Thing', slug: 'entry/thing' }]);
  assert.deepEqual(thing.usedBy, []);
  assert.equal(thing.examples[0].name, 'minimal');
  assert.match(present(thing.notes, 'the notes of thing'), /\w/);
  assert.equal(base.notes, null);
});

test('a row that refers to a short enum lists the codes, and opens to their meanings', () => {
  const thing = buildPageModels(files, notes, examples)[1];
  const color = rowOf(own(thing), 'color');
  assert.deepEqual(color.facts, [{ label: 'Allowed values', values: ['RED', 'GRN'], code: true }]);
  assert.deepEqual(color.child, {
    kind: 'codes',
    link: { title: 'Color', slug: 'enum/color' },
    codes: [{ code: 'RED', meaning: 'Red' }, { code: 'GRN', meaning: '' }],
    listed: true,
  });
  assert.equal(rowOf(own(thing), 'kind').child, null);
  assert.equal(rowOf(own(thing), 'tags').child, null);
  // Without a meaning to show, the row does not open.
  const bare = buildPageModels(files, NO_NOTES, NO_EXAMPLES)[1];
  assert.deepEqual(rowOf(own(bare), 'color').facts, [{ label: 'Allowed values', values: ['RED', 'GRN'], code: true }]);
  assert.equal(rowOf(own(bare), 'color').child, null);
});

test('a row that refers to an enum of more than 8 codes keeps the codes for the open part', () => {
  const letters = 'ABCDEFGHI'.split('');
  const build = (count: number) => buildPageModels([
    schemaFile('enum/e', { type: 'string', enum: letters.slice(0, count) }),
    schemaFile('entry/x', {
      properties: {
        one: { $ref: ID_PREFIX + 'enum/e.json', default: 'A' },
        list: { type: 'array', items: { $ref: ID_PREFIX + 'enum/e.json' } },
      },
    }),
  ], NO_NOTES, NO_EXAMPLES)[1];
  const [short, shortList] = own(build(8));
  // The default of a property with a $ref has the type of the enum: a text, so without quotes.
  assert.deepEqual(short.facts, [
    { label: 'Allowed values', values: letters.slice(0, 8), code: true },
    { label: 'Default', values: ['A'], code: true },
  ]);
  assert.equal(short.child, null);
  assert.deepEqual(shortList.facts, [{ label: 'Allowed values', values: letters.slice(0, 8), code: true }]);
  const [long, longList] = own(build(9));
  assert.deepEqual(long.facts, [{ label: 'Default', values: ['A'], code: true }]);
  assert.deepEqual(long.child, {
    kind: 'codes',
    link: { title: 'enum/e', slug: 'enum/e' },
    codes: letters.map(code => ({ code, meaning: '' })),
    listed: false,
  });
  assert.deepEqual(longList.facts, []);
  assert.equal(longList.child?.kind, 'codes');
  const [single] = own(build(1));
  assert.equal(single.facts[0].label, 'Allowed value');
});

test('type labels and facts follow the table', () => {
  const [model] = buildPageModels([schemaFile('core/t', {
    type: 'object',
    properties: {
      many: { type: 'string', enum: ['A', 'B'], default: 'A', description: 'Pick.' },
      text: { type: 'string', minLength: 2, maxLength: 5, pattern: '^a' },
      min: { type: 'string', minLength: 2 },
      max: { type: 'string', maxLength: 5 },
      list: { type: 'array', items: { type: 'integer' } },
      when: { type: 'string', format: 'date-time' },
      flag: { type: 'boolean', default: false },
      empty: { type: 'string', default: '' },
      loose: { enum: [1, 'x', null] },
      digits: { type: 'string', enum: ['1', 'false'], default: '1' },
      count: { type: 'number', enum: [1, 2], default: 1 },
      odd: { type: 'number', default: '1' },
      fixed: { type: 'string', minLength: 3, maxLength: 3 },
      one: { type: 'string', minLength: 1, maxLength: 1 },
      upToOne: { type: 'string', maxLength: 1 },
      fromOne: { type: 'string', minLength: 1 },
      oneToTwo: { type: 'string', minLength: 1, maxLength: 2 },
    },
  })], NO_NOTES, NO_EXAMPLES);
  const row = (n: string) => rowOf(own(model), n);
  assert.equal(label(row('many')), 'string');
  assert.deepEqual(row('many').facts, [
    { label: 'Allowed values', values: ['A', 'B'], code: true },
    { label: 'Default', values: ['A'], code: true },
  ]);
  assert.equal(row('many').description, 'Pick.');
  assert.deepEqual(row('text').facts, [
    { label: 'Length', values: ['2 to 5 characters'], code: false },
    { label: 'Pattern', values: ['^a'], code: true },
  ]);
  assert.deepEqual(row('min').facts, [{ label: 'Length', values: ['at least 2 characters'], code: false }]);
  assert.deepEqual(row('max').facts, [{ label: 'Length', values: ['at most 5 characters'], code: false }]);
  assert.equal(label(row('list')), 'array of integer');
  assert.deepEqual(row('list').facts, []);
  assert.equal(label(row('when')), 'string<date-time>');
  assert.deepEqual(row('flag').facts, [{ label: 'Default', values: ['false'], code: true }]);
  assert.deepEqual(row('empty').facts, [{ label: 'Default', values: ['""'], code: true }]);
  assert.equal(label(row('loose')), 'enum');
  // A text shows without quotes only if the property is of the type string. So "1" and 1 never look the same.
  assert.deepEqual(row('loose').facts, [{ label: 'Allowed values', values: ['1', '"x"', 'null'], code: true }]);
  assert.deepEqual(row('digits').facts, [
    { label: 'Allowed values', values: ['1', 'false'], code: true },
    { label: 'Default', values: ['1'], code: true },
  ]);
  assert.deepEqual(row('count').facts, [
    { label: 'Allowed values', values: ['1', '2'], code: true },
    { label: 'Default', values: ['1'], code: true },
  ]);
  assert.deepEqual(row('odd').facts, [{ label: 'Default', values: ['"1"'], code: true }]);
  const length = (n: string) => fact(row(n), 'Length')?.values;
  assert.deepEqual(length('fixed'), ['exactly 3 characters']);
  assert.deepEqual(length('one'), ['exactly 1 character']);
  assert.deepEqual(length('upToOne'), ['at most 1 character']);
  assert.deepEqual(length('fromOne'), ['at least 1 character']);
  assert.deepEqual(length('oneToTwo'), ['1 to 2 characters']);
});

test('a property without description takes the description of its $ref target', () => {
  const thing = buildPageModels(files, notes, examples)[1];
  const extra = buildPageModels([
    ...files,
    schemaFile('entry/other', { properties: { c: { $ref: ID_PREFIX + 'enum/color.json' } } }),
  ], NO_NOTES, NO_EXAMPLES)[3];
  assert.equal(own(extra)[0].description, 'The color of a thing.');
  assert.equal(rowOf(own(thing), 'color').description, 'The color of the thing');
});

test('a row describes a property by its description, else its title, else its $ref target', () => {
  const color = ID_PREFIX + 'enum/color.json';
  const model = buildPageModels([...files, schemaFile('entry/other', {
    properties: {
      both: { $ref: color, title: 'The title', description: 'The description' },
      titled: { $ref: color, title: 'The title only' },
      plain: { type: 'string', title: 'A plain title' },
      bare: { $ref: color },
    },
  })], NO_NOTES, NO_EXAMPLES)[3];
  const description = (n: string) => rowOf(own(model), n).description;
  assert.equal(description('both'), 'The description');
  assert.equal(description('titled'), 'The title only');
  assert.equal(description('plain'), 'A plain title');
  assert.equal(description('bare'), 'The color of a thing.');
});

test('items $ref gives an array of a link, opens to the target, and counts as used by', () => {
  const models = buildPageModels([
    ...files,
    schemaFile('entry/list', {
      properties: {
        c: { type: 'array', items: { $ref: ID_PREFIX + 'enum/color.json' } },
        b: { type: 'array', items: { $ref: ID_PREFIX + 'core/base.json' }, minItems: 2 },
      },
    }),
  ], NO_NOTES, NO_EXAMPLES);
  const [c, b] = own(models[3]);
  assert.deepEqual(c.type, [{ text: 'array of ' }, { text: 'string · ' }, { text: 'Color', slug: 'enum/color' }]);
  assert.deepEqual(c.facts, [{ label: 'Allowed values', values: ['RED', 'GRN'], code: true }]);
  assert.equal(c.child, null);
  assert.deepEqual(b.type, [{ text: 'array of ' }, { text: 'Base', slug: 'core/base' }]);
  assert.deepEqual(b.facts, [{ label: 'Items', values: ['at least 2'], code: false }]);
  assert.equal(b.child?.kind, 'object');
  assert.deepEqual(models[2].usedBy.map(l => l.slug), ['entry/list', 'entry/thing']);
});

test('a row that refers to an object schema opens to the view of that schema, at every depth', () => {
  const models = buildPageModels([
    schemaFile('core/leaf', { properties: { n: { type: 'number' } }, required: ['n'], additionalProperties: false }),
    schemaFile('core/mid', { properties: { leaf: { $ref: ID_PREFIX + 'core/leaf.json' }, s: { type: 'string' } } }),
    schemaFile('entry/top', { properties: { mid: { $ref: ID_PREFIX + 'core/mid.json' } } }),
  ], NO_NOTES, NO_EXAMPLES);
  const top = present(models.find(m => m.slug === 'entry/top'), 'the model of entry/top');
  const mid = own(top)[0];
  assert.deepEqual(mid.type, [{ text: 'core/mid', slug: 'core/mid' }]);
  const midChild = present(mid.child, 'the child of mid');
  assert.equal(midChild.kind, 'object');
  assert.deepEqual(midChild.link, { title: 'core/mid', slug: 'core/mid' });
  if (midChild.kind !== 'object') return;
  assert.deepEqual(midChild.view.groups[0].rows.map(r => r.name), ['leaf', 's']);
  assert.equal(midChild.view.additionalProperties, true);
  const leafChild = present(midChild.view.groups[0].rows[0].child, 'the child of leaf');
  if (leafChild.kind !== 'object') assert.fail('the child of leaf is not an object');
  assert.deepEqual(leafChild.view.groups[0].rows.map(r => [r.name, r.required]), [['n', true]]);
  assert.equal(leafChild.view.additionalProperties, false);
});

test('a schema never opens inside itself, and a schema without properties opens to its rule', () => {
  const [a, , c] = buildPageModels([
    schemaFile('core/a', { properties: { self: { $ref: ID_PREFIX + 'core/a.json' }, b: { $ref: ID_PREFIX + 'core/b.json' } } }),
    schemaFile('core/b', { properties: { back: { $ref: ID_PREFIX + 'core/a.json' } } }),
    schemaFile('core/c', { properties: { none: { $ref: ID_PREFIX + 'core/d.json' } } }),
    schemaFile('core/d', { type: 'object' }),
  ], NO_NOTES, NO_EXAMPLES);
  const [self, b] = own(a);
  assert.deepEqual(self.type, [{ text: 'core/a', slug: 'core/a' }]);
  assert.equal(self.child, null);
  const bChild = present(b.child, 'the child of b');
  if (bChild.kind !== 'object') assert.fail('the child of b is not an object');
  // a → b → back to a: the link stays, the tree stops.
  assert.equal(bChild.view.groups[0].rows[0].name, 'back');
  assert.equal(bChild.view.groups[0].rows[0].child, null);
  assert.deepEqual(own(c)[0].type, [{ text: 'core/d', slug: 'core/d' }]);
  const dChild = present(own(c)[0].child, 'the child of none');
  if (dChild.kind !== 'object') assert.fail('the child of none is not an object');
  assert.deepEqual(dChild.view.groups, [{ from: null, rows: [] }]);
  assert.equal(dChild.view.additionalProperties, true);
});

test('a name that every oneOf element requires is required, and the other names are the choice', () => {
  const [model] = buildPageModels([schemaFile('core/v', {
    properties: { type: { type: 'string' }, a: { type: 'number' }, b: { type: 'number' }, free: { type: 'string' } },
    oneOf: [{ required: ['type', 'a'] }, { required: ['type', 'b'] }],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(model.view.alternatives, [['a'], ['b']]);
  assert.deepEqual(own(model).map(r => [r.name, r.required, r.choice]), [
    ['type', true, false], ['a', false, true], ['b', false, true], ['free', false, false],
  ]);
});

test('a oneOf of a form that the page cannot describe fails and names the file', () => {
  const build = (oneOf: unknown) => () => buildPageModels([schemaFile('core/v', {
    properties: { a: { type: 'number' }, b: { type: 'number' } },
    oneOf,
  })], NO_NOTES, NO_EXAMPLES);
  // "a" alone, or "a" and "b": the real rule is that "b" must be absent.
  assert.throws(build([{ required: ['a'] }, { required: ['a', 'b'] }]), /core\/v\.json: an element of oneOf requires only names that every element requires/);
  assert.throws(build([{ required: ['a'] }, { required: ['a'] }]), /core\/v\.json: an element of oneOf requires only names/);
  assert.throws(build([{ required: ['a'] }]), /core\/v\.json: oneOf is not a list of at least two elements/);
  assert.throws(build({ required: ['a'] }), /core\/v\.json: oneOf is not a list of at least two elements/);
  assert.throws(build([{ required: ['a'] }, {}]), /core\/v\.json: element 2 of oneOf has no required list of names/);
  // A name of the choice needs a row for its mark.
  assert.throws(build([{ required: ['a'] }, { required: ['zz'] }]), /core\/v\.json: oneOf names "zz", which is not a property/);
  // A repeated name counts one time.
  const [repeated] = build([{ required: ['a', 'a'] }, { required: ['b'] }])();
  assert.deepEqual(repeated.view.alternatives, [['a'], ['b']]);
  assert.throws(build([{ required: 'a' }, { required: ['b'] }]), /core\/v\.json: element 1 of oneOf has no required list/);
  assert.throws(build([{ required: [] }, { required: ['b'] }]), /core\/v\.json: element 1 of oneOf has no required list/);
  assert.throws(build([{ required: ['a'] }, { required: [1] }]), /core\/v\.json: element 2 of oneOf has no required list/);
  assert.doesNotThrow(build([{ required: ['a'] }, { required: ['b'] }]));
});

test('an extended schema with its own allOf or oneOf fails and names both files', () => {
  const top = schemaFile('entry/x', { allOf: [{ $ref: ID_PREFIX + 'core/mid.json' }], properties: { a: { type: 'string' } } });
  const mid = (more: JsonObject) => schemaFile('core/mid', { properties: { m: { type: 'string' }, n: { type: 'string' } }, ...more });
  assert.throws(
    () => buildPageModels([files[0], mid({ allOf: [{ $ref: ID_PREFIX + 'core/base.json' }] }), top], NO_NOTES, NO_EXAMPLES),
    /entry\/x\.json: the extended schema core\/mid\.json has its own allOf/,
  );
  assert.throws(
    () => buildPageModels([mid({ oneOf: [{ required: ['m'] }, { required: ['n'] }] }), top], NO_NOTES, NO_EXAMPLES),
    /entry\/x\.json: the extended schema core\/mid\.json has its own oneOf/,
  );
  assert.doesNotThrow(() => buildPageModels([mid({}), top], NO_NOTES, NO_EXAMPLES));
});

test('two extended schemas with the same property fail and name the files and the property', () => {
  const top = (properties: JsonObject) => schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }, { $ref: ID_PREFIX + 'core/other.json' }],
    properties,
  });
  const other = schemaFile('core/other', { properties: { id: { type: 'string' }, extra: { type: 'string' } } });
  assert.throws(
    () => buildPageModels([files[0], other, top({})], NO_NOTES, NO_EXAMPLES),
    /entry\/x\.json: the extended schemas core\/base\.json and core\/other\.json both have the property "id"/,
  );
  // An own property of that name replaces both, so the page shows it one time.
  const [, , model] = buildPageModels([files[0], other, top({ id: { type: 'string' } })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(model.view.groups.map(group => group.rows.map(row => row.name)), [['id'], ['note'], ['extra']]);
});

test('a required name marks an own row, an inherited row, or is kept without a property', () => {
  const [, child] = buildPageModels([files[0], schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }],
    properties: { a: { type: 'string' }, b: { type: 'string' } },
    required: ['a', 'note', 'data', 'zz'],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(own(child).map(p => [p.name, p.required]), [['a', true], ['b', false]]);
  assert.deepEqual(inherited(child).rows.map(p => [p.name, p.required]), [['id', true], ['note', true]]);
  assert.deepEqual(child.view.requiredWithoutProperty, ['data', 'zz']);
  const [base] = buildPageModels(files, notes, examples);
  assert.deepEqual(base.view.groups.length, 1);
  assert.deepEqual(base.view.requiredWithoutProperty, []);
  assert.equal(rowOf(own(base), 'note').required, false);
});

test('a name that every oneOf element requires and that no property has is kept without a property', () => {
  const [model] = buildPageModels([schemaFile('core/v', {
    properties: { a: { type: 'number' }, b: { type: 'number' } },
    oneOf: [{ required: ['ghost', 'a'] }, { required: ['ghost', 'b'] }],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(model.view.requiredWithoutProperty, ['ghost']);
});

test('the inherited rows leave out a property that the schema redefines', () => {
  const [, child] = buildPageModels([files[0], schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }],
    properties: { id: { type: 'string', enum: ['x'] } },
    required: ['id'],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(own(child).map(p => [p.name, p.required]), [['id', true]]);
  assert.deepEqual(inherited(child).rows.map(p => p.name), ['note']);
  assert.deepEqual(child.view.requiredWithoutProperty, []);
});

test('a notes file for a slug that is not a schema fails and names the slug', () => {
  const bad = new Map<string, Notes>([['entry/ghost', { markdown: 'x', codes: null }]]);
  assert.throws(() => buildPageModels(files, bad, NO_EXAMPLES), /entry\/ghost/);
});

test('an example folder for a slug that is not a schema fails and names the slug', () => {
  const bad = new Map([['entry/ghost', [{ name: 'a', json: '{}' }]]]);
  assert.throws(() => buildPageModels(files, NO_NOTES, bad), /entry\/ghost/);
});

test('a code that the enum does not have fails and names the file', () => {
  const bad = new Map<string, Notes>([['enum/color', { markdown: null, codes: { BLU: 'Blue' } }]]);
  assert.throws(() => buildPageModels(files, bad, NO_EXAMPLES), /enum\/color\.codes\.json.*BLU/);
});

test('a $ref to an $id that no schema has fails and names the file', () => {
  const bad = schemaFile('entry/x', { properties: { p: { $ref: ID_PREFIX + 'enum/none.json' } } });
  assert.throws(() => buildPageModels([bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*enum\/none\.json/);
});

test('a property with its own properties fails and names the file', () => {
  const bad = schemaFile('entry/x', { properties: { p: { type: 'object', properties: { q: {} } } } });
  assert.throws(() => buildPageModels([bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*"p"/);
});

test('a patternProperties key that names no inherited property fails and names the file', () => {
  const bad = schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }],
    patternProperties: { '^(id|nope)$': {} },
  });
  assert.throws(() => buildPageModels([files[0], bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*nope/);
});

test('a patternProperties key of another form fails and names the file', () => {
  const bad = schemaFile('entry/x', { patternProperties: { '^x-': {} } });
  assert.throws(() => buildPageModels([bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*\^x-/);
});

test('a property without type, $ref and enum fails and names the file and the property', () => {
  const bad = schemaFile('entry/x', { properties: { bare: { description: 'No type' } } });
  assert.throws(() => buildPageModels([bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*"bare"/);
});

test('items without type and $ref fail and name the file and the property', () => {
  const bad = schemaFile('entry/x', { properties: { list: { type: 'array', items: {} } } });
  assert.throws(() => buildPageModels([bad], NO_NOTES, NO_EXAMPLES), /entry\/x\.json.*"list" items/);
});
