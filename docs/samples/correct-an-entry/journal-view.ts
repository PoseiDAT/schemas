import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Revision {
  file: string;
  entryId: string;
  entryType: string;
  revision: string;
  time: number;
  immutable: boolean;
  catches: string[];
}

// Read the files of the folder trip, next to this file.
// Skip each file that is not a JSON file, such as .DS_Store.
const folder = join(import.meta.dirname, 'trip');
const names = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort();

const revisions: Revision[] = names.map((name) => {
  const data = JSON.parse(readFileSync(join(folder, name), 'utf8'));
  const catches: { code: string; weight: number }[] = data.tow?.catches ?? [];
  return {
    file: name,
    entryId: data.entry_id,
    entryType: data.entry_type,
    revision: data.revision,
    time: Date.parse(data.revision),
    immutable: data.immutable,
    catches: catches.map((item) => `${item.code} ${item.weight}`),
  };
});

// Group the revisions by entry_id. Compare revisions as times, not as text.
// Two texts with different time offsets do not sort correctly as text.
const groups = new Map<string, Revision[]>();
for (const item of revisions) {
  const group = groups.get(item.entryId) ?? [];
  group.push(item);
  groups.set(item.entryId, group);
}

const lines: { time: number; text: string }[] = [];
const ignoredLines: string[] = [];

for (const group of groups.values()) {
  group.sort((a, b) => a.time - b.time);

  // No revision after an immutable revision counts.
  const immutableAt = group.findIndex((item) => item.immutable);
  const counted = immutableAt === -1 ? group : group.slice(0, immutableAt + 1);
  const ignored = immutableAt === -1 ? [] : group.slice(immutableAt + 1);

  const current = counted[counted.length - 1];
  const first = counted[0];
  if (current === undefined || first === undefined) continue;

  let text = `${current.entryType}: revision ${current.revision}, ${counted.length} ${counted.length === 1 ? 'revision' : 'revisions'}`;
  if (current.catches.length > 0) text += `, catches ${current.catches.join(', ')}`;
  lines.push({ time: first.time, text });

  for (const item of ignored) {
    ignoredLines.push(`This file ignores the revision ${item.revision} in trip/${item.file}, because the ${current.entryType} entry is immutable.`);
  }
}

// One line for each entry, in the order of its first revision.
lines.sort((a, b) => a.time - b.time);
for (const line of lines) console.log(line.text);
for (const line of ignoredLines) console.log(line);
