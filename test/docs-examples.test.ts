import * as fs from 'fs';
import * as path from 'path';
import { JSONSchema7 } from 'json-schema';
import { validateSchema } from '../src/schema-validator';
import { schemas } from '../src/schemas';

const examplesDir = path.join(__dirname, '../docs/examples');
function listJsonFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const result: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...listJsonFiles(full));
    else if (entry.name.endsWith('.json')) result.push(full);
  }
  return result.sort();
}

// Ajv has the schemas registered by $id, so use the loaded schema object and do not compile a copy.
//
function findSchema(node: Record<string, unknown>, id: string): JSONSchema7 | undefined {
  if (node.$id === id) return node as JSONSchema7;
  for (const child of Object.values(node)) {
    if (child && typeof child === 'object') {
      const found = findSchema(child as Record<string, unknown>, id);
      if (found) return found;
    }
  }
  return undefined;
}

const files = listJsonFiles(examplesDir);   // recursive, sorted

describe('documentation examples', () => {
  test('there is at least one example', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  test.each(files)('%s is valid against its schema', (file) => {
    const slug = path.relative(examplesDir, path.dirname(file)).split(path.sep).join('/');
    const schema = findSchema(schemas as unknown as Record<string, unknown>, `https://poseidat.org/schema/${slug}.json`);
    expect(schema).toBeDefined();
    const object = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(validateSchema({ object, schema: schema as JSONSchema7 })).toEqual([]);
  });
});
