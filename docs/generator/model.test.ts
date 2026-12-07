import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { ID_PREFIX, loadSchemas } from './schemas.ts';
import type { JsonObject, Notes, SchemaFile } from './types.ts';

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

test('buildPageModels builds the models of the fixtures', () => {
  const models = buildPageModels(files, notes, examples);
  assert.deepEqual(models.map(m => m.slug), files.map(f => f.slug));
  const [base, thing, color] = models;

  assert.equal(thing.kind, 'object');
  assert.equal(thing.title, 'Thing');
  assert.equal(thing.id, 'https://poseidat.org/schema/entry/thing.json');
  assert.deepEqual(thing.extends, [{ title: 'Base', slug: 'core/base' }]);
  assert.deepEqual(thing.inherited[0].from, { title: 'Base', slug: 'core/base' });
  assert.deepEqual(thing.inherited[0].properties.map(p => p.name), ['id', 'note']);
  assert.equal(thing.inherited[0].properties[0].required, true);
  assert.equal(thing.inherited[0].properties[1].required, false);
  assert.equal(thing.additionalProperties, false);
  assert.equal(base.additionalProperties, true);
  assert.deepEqual(thing.alternatives, [['color'], ['tags']]);

  const prop = (n: string) => present(thing.properties.find(p => p.name === n), `the property ${n} of thing`);
  const type = (n: string) => prop(n).type;
  assert.equal(type('kind'), '`"thing"`');
  assert.equal(type('color'), '[Color](/reference/enum/color/)');
  assert.equal(type('tags'), 'array of string, unique, at least 1');
  assert.equal(base.properties[0].type, 'string, uuid');
  assert.equal(prop('kind').required, true);
  assert.equal(prop('color').required, false);

  assert.equal(thing.properties.some(p => p.name.startsWith('^')), false);
  assert.deepEqual(thing.properties.map(p => p.name), ['kind', 'color', 'tags']);

  assert.equal(color.kind, 'enum');
  assert.deepEqual(color.codes, [{ code: 'RED', meaning: 'Red' }, { code: 'GRN', meaning: '' }]);
  assert.deepEqual(color.usedBy, [{ title: 'Thing', slug: 'entry/thing' }]);
  assert.deepEqual(base.usedBy, [{ title: 'Thing', slug: 'entry/thing' }]);
  assert.deepEqual(thing.usedBy, []);
  assert.equal(thing.examples[0].name, 'minimal');
  assert.match(present(thing.notes, 'the notes of thing'), /\w/);
  assert.equal(base.notes, null);
});

test('type strings follow the table', () => {
  const [model] = buildPageModels([schemaFile('core/t', {
    type: 'object',
    properties: {
      many: { type: 'string', enum: ['A', 'B'], default: 'A', description: 'Pick.' },
      text: { type: 'string', minLength: 2, maxLength: 5, pattern: '^a' },
      min: { type: 'string', minLength: 2 },
      max: { type: 'string', maxLength: 5 },
      list: { type: 'array', items: { type: 'integer' } },
    },
  })], NO_NOTES, NO_EXAMPLES);
  const row = (n: string) => present(model.properties.find(p => p.name === n), `the property ${n}`);
  assert.equal(row('many').type, 'one of `"A"`, `"B"`');
  assert.equal(row('many').description, 'Pick. Default: `"A"`.');
  assert.equal(row('text').type, 'string, 2 to 5 characters, pattern `^a`');
  assert.equal(row('min').type, 'string, at least 2 characters');
  assert.equal(row('max').type, 'string, at most 5 characters');
  assert.equal(row('list').type, 'array of integer');
});

test('the Default sentence follows a full stop', () => {
  const [model] = buildPageModels([schemaFile('core/t', {
    properties: {
      bare: { type: 'string', default: 'a', description: 'The type identifier' },
      stop: { type: 'string', default: 'a', description: 'The type.' },
      ask: { type: 'string', default: 'a', description: 'Is it?' },
      shout: { type: 'string', default: 'a', description: 'Is it!' },
      empty: { type: 'boolean', default: false },
    },
  })], NO_NOTES, NO_EXAMPLES);
  const description = (n: string) => model.properties.find(p => p.name === n)?.description;
  assert.equal(description('bare'), 'The type identifier. Default: `"a"`.');
  assert.equal(description('stop'), 'The type. Default: `"a"`.');
  assert.equal(description('ask'), 'Is it? Default: `"a"`.');
  assert.equal(description('shout'), 'Is it! Default: `"a"`.');
  assert.equal(description('empty'), 'Default: `false`.');
});

test('a property without description takes the description of its $ref target', () => {
  const thing = buildPageModels(files, notes, examples)[1];
  const extra = buildPageModels([
    ...files,
    schemaFile('entry/other', { properties: { c: { $ref: ID_PREFIX + 'enum/color.json' } } }),
  ], NO_NOTES, NO_EXAMPLES)[3];
  assert.equal(extra.properties[0].description, 'The color of a thing.');
  assert.equal(present(thing.properties.find(p => p.name === 'color'), 'the property color of thing').description, 'The color of the thing');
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
  const description = (n: string) => model.properties.find(p => p.name === n)?.description;
  assert.equal(description('both'), 'The description');
  assert.equal(description('titled'), 'The title only');
  assert.equal(description('plain'), 'A plain title');
  assert.equal(description('bare'), 'The color of a thing.');
});

test('items $ref gives an array of a link and counts as used by', () => {
  const models = buildPageModels([
    ...files,
    schemaFile('entry/list', { properties: { c: { type: 'array', items: { $ref: ID_PREFIX + 'enum/color.json' } } } }),
  ], NO_NOTES, NO_EXAMPLES);
  assert.equal(models[3].properties[0].type, 'array of [Color](/reference/enum/color/)');
  assert.deepEqual(models[2].usedBy.map(l => l.slug), ['entry/list', 'entry/thing']);
});

test('a required name marks an own row, an inherited row, or is kept without a property', () => {
  const [, child] = buildPageModels([files[0], schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }],
    properties: { a: { type: 'string' }, b: { type: 'string' } },
    required: ['a', 'note', 'data', 'zz'],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(child.properties.map(p => [p.name, p.required]), [['a', true], ['b', false]]);
  assert.deepEqual(child.inherited[0].properties.map(p => [p.name, p.required]), [['id', true], ['note', true]]);
  assert.deepEqual(child.requiredWithoutProperty, ['data', 'zz']);
  const [base] = buildPageModels(files, notes, examples);
  assert.deepEqual(base.inherited, []);
  assert.deepEqual(base.requiredWithoutProperty, []);
  assert.equal(base.properties.find(p => p.name === 'note')?.required, false);
});

test('the inherited rows leave out a property that the schema redefines', () => {
  const [, child] = buildPageModels([files[0], schemaFile('entry/x', {
    allOf: [{ $ref: ID_PREFIX + 'core/base.json' }],
    properties: { id: { type: 'string', enum: ['x'] } },
    required: ['id'],
  })], NO_NOTES, NO_EXAMPLES);
  assert.deepEqual(child.properties.map(p => [p.name, p.required]), [['id', true]]);
  assert.deepEqual(child.inherited[0].properties.map(p => p.name), ['note']);
  assert.deepEqual(child.requiredWithoutProperty, []);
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
