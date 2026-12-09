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

test('a row that refers to an enum opens to the codes with their meanings', () => {
  const thing = buildPageModels(files, notes, examples)[1];
  assert.deepEqual(rowOf(own(thing), 'color').child, {
    kind: 'codes',
    link: { title: 'Color', slug: 'enum/color' },
    codes: [{ code: 'RED', meaning: 'Red' }, { code: 'GRN', meaning: '' }],
  });
  assert.equal(rowOf(own(thing), 'kind').child, null);
  assert.equal(rowOf(own(thing), 'tags').child, null);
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
      loose: { enum: [1, 'x'] },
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
  assert.deepEqual(row('loose').facts, [{ label: 'Allowed values', values: ['1', 'x'], code: true }]);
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
  assert.equal(c.child?.kind, 'codes');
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

test('a schema never opens inside itself, and a schema without properties does not open', () => {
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
  assert.equal(own(c)[0].child, null);
  assert.deepEqual(own(c)[0].type, [{ text: 'core/d', slug: 'core/d' }]);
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

test('oneOf elements keep all their names if one of them has only the shared names', () => {
  const [model] = buildPageModels([schemaFile('core/v', {
    properties: { a: { type: 'number' }, b: { type: 'number' } },
    oneOf: [{ required: ['a'] }, { required: ['a', 'b'] }],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(model.view.alternatives, [['a'], ['a', 'b']]);
  assert.deepEqual(own(model).map(r => [r.name, r.required, r.choice]), [['a', false, true], ['b', false, true]]);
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
