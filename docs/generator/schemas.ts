import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { JsonObject, SchemaFile } from './types.ts';

export const ID_PREFIX = 'https://poseidat.org/schema/';

type Location = 'root' | 'property' | 'items' | 'allOfElement' | 'oneOfElement' | 'patternValue';

/**
 * The keywords the generator knows, by location. A new keyword, for example
 * after a schema version update, needs two changes: an entry in this table and
 * a rule in model.ts that shows it on the page.
 */
const ALLOWED_KEYWORDS: Record<Location, readonly string[]> = {
  root: [
    '$schema', '$id', 'title', 'description', 'type', 'properties', 'required',
    'enum', 'allOf', 'oneOf', 'patternProperties', 'additionalProperties',
  ],
  property: [
    'description', 'title', 'type', 'format', 'default', 'enum', '$ref', 'items',
    'minItems', 'uniqueItems', 'minLength', 'maxLength', 'pattern',
  ],
  items: ['$ref', 'type'],
  allOfElement: ['$ref'],
  oneOfElement: ['required'],
  patternValue: ['title', 'description'],
};

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listJsonFiles(dir: string, prefix: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) result.push(...listJsonFiles(join(dir, entry.name), rel + '/'));
    else if (entry.name.endsWith('.json')) result.push(rel);
  }
  return result;
}

export function loadSchemas(schemaDir: string): SchemaFile[] {
  const files = listJsonFiles(schemaDir, '').map((relPath): SchemaFile => {
    const schema: unknown = JSON.parse(readFileSync(join(schemaDir, relPath), 'utf8'));
    if (!isObject(schema)) throw new Error(`${relPath} is not a JSON object`);
    const id = schema.$id;
    if (id !== ID_PREFIX + relPath) {
      throw new Error(`${relPath}: the $id is ${JSON.stringify(id)}, expected "${ID_PREFIX + relPath}"`);
    }
    return { slug: relPath.slice(0, -'.json'.length), relPath, id, schema };
  });
  return files.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

export function assertKnownKeywords(file: SchemaFile): void {
  const fail = (keyword: string, pointer: string): never => {
    throw new Error(`Unknown keyword "${keyword}" in ${file.relPath} at ${pointer}`);
  };

  const check = (node: unknown, location: Location, pointer: string): void => {
    if (!isObject(node)) return fail('(not an object)', pointer);
    const allowed = ALLOWED_KEYWORDS[location];
    for (const keyword of Object.keys(node)) {
      if (!allowed.includes(keyword)) fail(keyword, pointer);
    }
    const at = (...parts: (string | number)[]) =>
      (pointer === '/' ? '' : pointer) + '/' + parts.join('/');

    if (location === 'root') {
      if ('properties' in node) {
        const props = node.properties;
        if (!isObject(props)) return fail('properties', pointer);
        for (const [name, value] of Object.entries(props)) check(value, 'property', at('properties', name));
      }
      for (const key of ['allOf', 'oneOf'] as const) {
        if (!(key in node)) continue;
        const list = node[key];
        if (!Array.isArray(list)) return fail(key, pointer);
        list.forEach((value, i) =>
          check(value, key === 'allOf' ? 'allOfElement' : 'oneOfElement', at(key, i)));
      }
      if ('patternProperties' in node) {
        const patterns = node.patternProperties;
        if (!isObject(patterns)) return fail('patternProperties', pointer);
        for (const [name, value] of Object.entries(patterns)) {
          check(value, 'patternValue', at('patternProperties', name));
        }
      }
      if ('additionalProperties' in node && typeof node.additionalProperties !== 'boolean') {
        fail('additionalProperties', pointer);
      }
    } else if (location === 'property' && 'items' in node) {
      check(node.items, 'items', at('items'));
    }
  };

  check(file.schema, 'root', '/');
}
