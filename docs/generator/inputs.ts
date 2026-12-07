import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Notes } from './types.ts';

const IGNORED = ['.DS_Store'];

/** Every file below dir as a list of path segments. Folders are walked, other entries are files. */
function walk(dir: string, prefix: string[] = []): string[][] {
  const result: string[][] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED.includes(entry.name)) continue;
    if (entry.isDirectory()) result.push(...walk(join(dir, entry.name), [...prefix, entry.name]));
    else result.push([...prefix, entry.name]);
  }
  return result;
}

function parseJson(path: string, label: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: invalid JSON (${(error as Error).message})`);
  }
}

export function loadNotes(notesDir: string): Map<string, Notes> {
  const result = new Map<string, Notes>();
  if (!existsSync(notesDir)) return result;
  const entry = (slug: string): Notes => {
    let notes = result.get(slug);
    if (!notes) result.set(slug, (notes = { markdown: null, codes: null }));
    return notes;
  };

  for (const segments of walk(notesDir)) {
    const rel = segments.join('/');
    const path = join(notesDir, ...segments);
    const group = segments.length === 2 ? segments[0] : '';
    const name = segments[segments.length - 1];
    if (group && name.endsWith('.codes.json') && name.length > '.codes.json'.length) {
      const slug = `${group}/${name.slice(0, -'.codes.json'.length)}`;
      const value = parseJson(path, rel, readFileSync(path, 'utf8'));
      if (typeof value !== 'object' || value === null || Array.isArray(value)
        || !Object.values(value).every(v => typeof v === 'string')) {
        throw new Error(`${rel}: expected one JSON object that maps a code to a meaning (string)`);
      }
      entry(slug).codes = value as Record<string, string>;
    } else if (group && name.endsWith('.md') && name.length > '.md'.length) {
      entry(`${group}/${name.slice(0, -'.md'.length)}`).markdown = readFileSync(path, 'utf8').trimEnd();
    } else {
      throw new Error(`Unknown file in the notes folder: ${rel} (expected <group>/<slug>.md or <group>/<slug>.codes.json)`);
    }
  }
  return result;
}

export function loadExamples(examplesDir: string): Map<string, { name: string; json: string }[]> {
  const result = new Map<string, { name: string; json: string }[]>();
  if (!existsSync(examplesDir)) return result;

  for (const segments of walk(examplesDir).sort((a, b) => (a.join('/') < b.join('/') ? -1 : 1))) {
    const rel = segments.join('/');
    const last = segments[segments.length - 1];
    if (segments.length !== 3 || !last.endsWith('.json') || last === '.json') {
      throw new Error(`Unknown file in the examples folder: ${rel} (expected <group>/<slug>/<name>.json)`);
    }
    const path = join(examplesDir, ...segments);
    const json = readFileSync(path, 'utf8').trimEnd();
    parseJson(path, rel, json);
    const slug = `${segments[0]}/${segments[1]}`;
    const list = result.get(slug) ?? [];
    list.push({ name: last.slice(0, -'.json'.length), json });
    result.set(slug, list);
  }
  return result;
}
