import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { readManifest } from './conformance.ts';
import { startReceiver } from './receiver.ts';
import type { Answer } from './receiver.ts';

// Ties the Journal API pages to the fixed rule headings, to the sample manifest, to the schemas,
// and to the lesson receiver. Also guards the wording of every hand-written page.

const docsDir = resolve(import.meta.dirname, '..');
const pagesDir = join(docsDir, 'src', 'content', 'docs');
const journalApiDir = join(pagesDir, 'journal-api');

function readJournalApiPage(name: string): string {
  return readFileSync(join(journalApiDir, name), 'utf8');
}

const requiredRules = [
  '### J1. Administrative provisioning',
  '### J2. Journal identity',
  '### J3. Derived vessel identity',
  '### E1. Submission',
  '### E2. Append-only correction',
  '### E3. Duplicate revision',
  '### E4. No back-dating',
  '### E5. Immutability',
  '### E6. Singleton entry types',
  '### E7. Archiving',
  '### V1. Schema validation',
  '### V2. Structured validation errors',
  '### V3. Distinguishable failures',
  '### V4. Rejected-payload retention',
];

const recommendedRules = [
  '### Q1. Scoped listing',
  '### Q2. Revision semantics in reads',
  '### A1. Authenticated clients with per-journal grants',
  '### A2. Entry-type allowlists',
  '### A3. Mechanism is free, revocation is not',
];

/** The rule headings of a page, in page order. */
function ruleHeadings(text: string): string[] {
  return text.split('\n').filter((line) => /^#{1,6} [A-Z]\d+\. /.test(line));
}

/** The link target of a heading, as Starlight makes it for these ASCII titles. */
function slug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-');
}

/** The anchor of each rule heading of the requirements page, by rule identifier. */
function requirementAnchors(): Map<string, string> {
  const anchors = new Map<string, string>();
  for (const heading of ruleHeadings(readJournalApiPage('requirements.md'))) {
    const title = heading.replace(/^#+ /, '');
    anchors.set(title.split('.')[0] ?? '', `/journal-api/requirements/#${slug(title)}`);
  }
  return anchors;
}

test('rules: the requirements page has one heading for each of J1 to J3, E1 to E7, V1 to V4, with the fixed titles', () => {
  assert.deepEqual(ruleHeadings(readJournalApiPage('requirements.md')), requiredRules);
});

test('rules: the capabilities page has one heading for each of Q1, Q2, A1 to A3, with the fixed titles', () => {
  assert.deepEqual(ruleHeadings(readJournalApiPage('recommended-capabilities.md')), recommendedRules);
});

test('rules: each rule of the manifest is a rule heading on the requirements page', () => {
  const anchors = requirementAnchors();
  for (const sample of readManifest().samples) {
    if (sample.rule === undefined) continue;
    assert.ok(anchors.has(sample.rule), `${sample.file}: rule ${sample.rule} has no heading on the requirements page`);
  }
});

interface SampleRow {
  /** The file as in the manifest, for example trip/03-departure.json. */
  file: string;
  /** The cells of the row after the file cell. */
  rest: string[];
}

const conformanceLink = /\]\(\/conformance\/((?:trip|minimal|invalid)\/[^)]+)\)/;

/** Each table row of the samples page that links to a sample file, in page order. */
function sampleRows(): SampleRow[] {
  const rows: SampleRow[] = [];
  for (const line of readJournalApiPage('conformance-samples.md').split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    const at = cells.findIndex((cell) => conformanceLink.test(cell));
    if (at < 0) continue;
    const file = conformanceLink.exec(cells[at] ?? '')?.[1] ?? '';
    rows.push({ file, rest: cells.slice(at + 1) });
  }
  return rows;
}

test('samples page: the tables name the same files as the manifest', () => {
  const rows = sampleRows();
  const samples = readManifest().samples;
  for (const group of ['trip', 'minimal', 'invalid']) {
    const onPage = rows.map((row) => row.file).filter((file) => file.startsWith(`${group}/`));
    const inManifest = samples.map((sample) => sample.file).filter((file) => file.startsWith(`${group}/`));
    const missing = inManifest.filter((file) => !onPage.includes(file));
    const extra = onPage.filter((file) => !inManifest.includes(file));
    assert.deepEqual(
      onPage,
      inManifest,
      `${group}: not on the page: ${missing.join(', ') || 'none'}. Not in the manifest: ${extra.join(', ') || 'none'}.`,
    );
  }
});

test('samples page: each rejection row has the rule and the after file of the manifest', () => {
  const anchors = requirementAnchors();
  const rows = new Map(sampleRows().map((row) => [row.file, row.rest]));
  for (const sample of readManifest().samples) {
    if (sample.outcome !== 'rejected') continue;
    const rest = rows.get(sample.file);
    assert.ok(rest, `${sample.file}: no table row on the samples page`);
    const [ruleCell, afterCell] = rest;
    assert.equal(ruleCell, `[${sample.rule}](${anchors.get(sample.rule ?? '')})`, `${sample.file}: rule cell`);
    if (sample.after === undefined) assert.equal(afterCell, '', `${sample.file}: the after cell must be empty`);
    else assert.match(afterCell ?? '', new RegExp(`\\]\\(/conformance/${sample.after.replace(/\./g, '\\.')}\\)$`), `${sample.file}: after cell`);
  }
});

test('samples page: links to the manifest and the two journal documents', () => {
  const text = readJournalApiPage('conformance-samples.md');
  const targets = ['/conformance/manifest.json', ...readManifest().journals.map((file) => `/conformance/${file}`)];
  for (const target of targets) assert.ok(text.includes(`](${target})`), `no link to ${target}`);
});

/** Each file below a folder, as an absolute path. */
function filesBelow(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

test('pages: no page under docs/src/content/docs or file under docs/schema-notes links to poseidat.github.io or to a schema file on github.com', () => {
  const pages = filesBelow(pagesDir).filter((file) => file.endsWith('.md') || file.endsWith('.mdx'));
  assert.ok(pages.some((file) => file.includes(`${join('journal-api', 'index.md')}`)), 'the Journal API overview is not found');
  const files = [...pages, ...filesBelow(join(docsDir, 'schema-notes'))];
  const forbidden = [
    /poseidat\.github\.io/i,
    /github(?:usercontent)?\.com\/[^\s)"']*\/src\/schema/i,
    /github(?:usercontent)?\.com\/[^\s)"']*\.json/i,
  ];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of forbidden) assert.doesNotMatch(text, pattern, file);
  }
});

/** Each hand-written page: each .md and .mdx file below docs/src/content/docs, outside the generated folder reference. */
function handWrittenPages(): string[] {
  return filesBelow(pagesDir)
    .filter((file) => file.endsWith('.md') || file.endsWith('.mdx'))
    .filter((file) => relative(pagesDir, file).split(sep)[0] !== 'reference');
}

test('pages: the words should, would, may, might and could are in no hand-written page, outside code', () => {
  const pages = handWrittenPages();
  assert.ok(pages.some((file) => file.endsWith(join('journal-api', 'requirements.md'))), 'the requirements page is not found');
  assert.ok(pages.some((file) => file.endsWith('.mdx')), 'no .mdx page is found');
  assert.ok(!pages.some((file) => relative(pagesDir, file).startsWith(`reference${sep}`)), 'a generated reference page is in the list');
  const problems: string[] = [];
  for (const file of pages) {
    const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
    for (const line of text.split('\n')) {
      const hit = /\b(should|would|may|might|could)\b/i.exec(line);
      if (hit !== null) problems.push(`${relative(docsDir, file)}: the word "${hit[0]}" in: ${line.trim()}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('pages: no hand-written page and no file under docs/schema-notes holds (confirm), mcatch, m-catch, or a path that starts with planning/', () => {
  const files = [...handWrittenPages(), ...filesBelow(join(docsDir, 'schema-notes'))];
  assert.ok(files.some((file) => file.endsWith('.codes.json')), 'no file of docs/schema-notes is found');
  const forbidden = [/\(confirm\)/i, /m-?catch/i, /(?<![\w./-])planning\//];
  const problems: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      const hit = pattern.exec(text);
      if (hit !== null) problems.push(`${relative(docsDir, file)}: "${hit[0]}"`);
    }
  }
  assert.deepEqual(problems, []);
});

/** The rule identifiers in a table cell, such as E3 in [E3](/journal-api/requirements/#e3-duplicate-revision). */
function cellRules(cell: string): string[] {
  return [...cell.matchAll(/\[([A-Z]\d+)\]\(/g)].map((match) => match[1] ?? '');
}

/** The status for each rule in the status table of the uploader contract on the interface page. */
function interfaceStatuses(): Map<string, number> {
  const statuses = new Map<string, number>();
  for (const line of readJournalApiPage('http-interface.md').split('\n')) {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 3 || !/^\d{3}$/.test(cells[0] ?? '')) continue;
    for (const rule of cellRules(cells[2] ?? '')) {
      assert.ok(!statuses.has(rule), `rule ${rule} is in two rows of the status table`);
      statuses.set(rule, Number(cells[0]));
    }
  }
  return statuses;
}

test('interface page and lesson receiver: the status for E3, E4, E5, E6 and V1 is the same', async (t) => {
  const statuses = interfaceStatuses();
  const receiver = await startReceiver(t, { fixedPort: false });
  const readEntry = (readerPath: string): Record<string, unknown> =>
    JSON.parse(readFileSync(join(receiver.folder.dir, readerPath), 'utf8')) as Record<string, unknown>;
  const sendChanged = (readerPath: string, changes: Record<string, unknown>): Promise<Answer> =>
    receiver.post(JSON.stringify({ ...readEntry(readerPath), ...changes }));
  const stored = async (answer: Promise<Answer>): Promise<void> => assert.equal((await answer).status, 200);

  await stored(receiver.send('trip/departure.json'));
  await stored(receiver.send('trip/fishing-activity.json'));
  await stored(receiver.send('trip/fishing-activity-revision-2.json'));
  await stored(receiver.send('measurements/equipment-inventory.json'));
  // One request for each rule. Each request breaks only that rule.
  const requests: [string, () => Promise<Answer>][] = [
    ['E3', () => receiver.send('trip/departure.json')],
    ['E4', () => sendChanged('trip/fishing-activity.json', { revision: '2021-03-08T12:00:00Z' })],
    ['E5', () => receiver.send('trip/departure-revision-2.json')],
    ['E6', () => sendChanged('measurements/equipment-inventory.json', { entry_id: '7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918', revision: '2021-03-09T03:30:00Z' })],
    ['V1', () => receiver.send('refused/arrival-without-port.json')],
  ];
  for (const [rule, request] of requests) {
    const answer = await request();
    const body = JSON.parse(answer.body) as { error?: { rule?: string } };
    assert.equal(body.error?.rule, rule, answer.body);
    assert.ok(statuses.has(rule), `rule ${rule} is not in the status table of the interface page`);
    assert.equal(answer.status, statuses.get(rule), `rule ${rule}: the interface page says ${statuses.get(rule)}, the receiver answers ${answer.status}`);
  }
});

/** The payload names in the first column of the payload table of a page, in page order. */
function payloadTableNames(text: string): string[] {
  return [...text.matchAll(/^ *\| \[`(\w+)`\]\(\/reference\/core\/measurement\/[\w-]+\/\) \|/gm)].map((match) => match[1] ?? '');
}

test('payload tables: the explanation page and lesson 2 name exactly the payload properties of the Measurement value schema', () => {
  const schemaPath = join(docsDir, '..', 'src', 'schema', 'core', 'measurement', 'measurement-value.json');
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as { properties: Record<string, unknown> };
  const payloads = Object.keys(schema.properties).filter((name) => name !== 'type').sort();
  assert.ok(payloads.length > 1, 'the schema has no payload properties');
  for (const page of ['explanation/journal-and-entries.md', 'tutorials/record-a-measurement.mdx']) {
    const names = payloadTableNames(readFileSync(join(pagesDir, page), 'utf8'));
    assert.deepEqual([...names].sort(), payloads, `${page}: the payload table`);
    assert.equal(new Set(names).size, names.length, `${page}: a payload is in two rows`);
  }
});

test('explanation page: the JSON example of the section Measurements equals the conformance sample 06', () => {
  const text = readFileSync(join(pagesDir, 'explanation', 'journal-and-entries.md'), 'utf8');
  const section = text.slice(text.indexOf('\n## Measurements\n'));
  const end = section.indexOf('\n## ', 1);
  const block = /```json\n([\s\S]*?)```/.exec(end < 0 ? section : section.slice(0, end))?.[1];
  assert.ok(block !== undefined, 'the section Measurements has no JSON code block');
  const sample = readFileSync(join(docsDir, 'public', 'conformance', 'trip', '06-device-measurement-position.json'), 'utf8');
  assert.deepEqual(JSON.parse(block), JSON.parse(sample));
  assert.equal(block, sample);
});
