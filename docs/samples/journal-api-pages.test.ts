import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readManifest } from './conformance.ts';

// Ties the Journal API pages to the fixed rule headings and to the sample manifest.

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

test('pages: the words should, would, may, might and could are in no journal-api page', () => {
  const names = readdirSync(journalApiDir).filter((name) => name.endsWith('.md') || name.endsWith('.mdx'));
  assert.equal(names.length, 5);
  for (const name of names) {
    const text = readJournalApiPage(name).replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
    const hit = /\b(should|would|may|might|could)\b/i.exec(text);
    assert.equal(hit, null, `${name}: the word "${hit?.[0]}"`);
  }
});
