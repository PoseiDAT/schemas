import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadExamples, loadNotes } from './inputs.ts';
import { buildPageModels } from './model.ts';
import { renderIndex, renderPage } from './render.ts';
import { assertKnownKeywords, loadSchemas } from './schemas.ts';

export interface GenerateOptions {
  schemaDir: string;
  notesDir: string;
  examplesDir: string;
  /** Receives <slug>.md and index.md. The generator deletes this folder first. */
  outDir: string;
  /** Receives <slug>.json. The generator deletes this folder first. */
  publicDir: string;
}

/**
 * pages counts the index page. codesWithoutMeaning counts the codes of enum pages only.
 * requiredWithoutProperty lists the pages that require a name that no property has.
 */
export interface GenerateResult {
  pages: number;
  codesWithoutMeaning: number;
  requiredWithoutProperty: { slug: string; names: string[] }[];
}

/** The lines that the CLI prints after a run. */
export function summaryLines(result: GenerateResult): string[] {
  const lines = [`Generated ${result.pages} pages. Enum codes without a meaning: ${result.codesWithoutMeaning}.`];
  const missing = result.requiredWithoutProperty;
  const count = missing.reduce((sum, page) => sum + page.names.length, 0);
  if (count > 0) {
    const list = missing.map(page => `${page.slug}: ${page.names.join(', ')}`).join('; ');
    lines.push(`Required names without a property: ${count} (${list})`);
  }
  return lines;
}

export function generate(options: GenerateOptions): GenerateResult {
  // Everything that can fail runs before the first delete.
  const files = loadSchemas(options.schemaDir);
  for (const file of files) assertKnownKeywords(file);
  const models = buildPageModels(files, loadNotes(options.notesDir), loadExamples(options.examplesDir));
  const pages = models.map(model => ({ path: `${model.slug}.md`, text: renderPage(model) }));
  pages.push({ path: 'index.md', text: renderIndex(models) });

  rmSync(options.outDir, { recursive: true, force: true });
  rmSync(options.publicDir, { recursive: true, force: true });

  for (const page of pages) {
    const target = join(options.outDir, page.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, page.text);
  }
  for (const file of files) {
    const target = join(options.publicDir, file.relPath);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(options.schemaDir, file.relPath), target);
  }

  const codesWithoutMeaning = models
    .filter(model => model.kind === 'enum')
    .reduce((sum, model) => sum + model.codes.filter(c => c.meaning === '').length, 0);
  const requiredWithoutProperty = models
    .filter(model => model.view.requiredWithoutProperty.length > 0)
    .map(model => ({ slug: model.slug, names: model.view.requiredWithoutProperty }));
  return { pages: pages.length, codesWithoutMeaning, requiredWithoutProperty };
}
