import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

// Reads the pages of the site as text, without an MDX parser.
// It knows only the forms that the pages use. For another form, it stops with an error.

const docsDir = resolve(import.meta.dirname, '..');
const pagesDir = join(docsDir, 'src', 'content', 'docs');

export interface Page {
  /** The path below src/content/docs/, such as tutorials/first-journal.mdx. */
  path: string;
  text: string;
}

export interface PageCode {
  /** The value of the title attribute, or undefined. */
  title: string | undefined;
  /** The file of each import in the code expression, as a path below docs/. */
  repoPaths: string[];
}

/** Reads one page. `path` is below src/content/docs/. */
export function readPage(path: string): Page {
  return { path, text: readFileSync(join(pagesDir, path), 'utf8') };
}

/** Reads each .mdx page of a folder below src/content/docs/, or of all folders. */
export function readPages(folder = ''): Page[] {
  return readdirSync(join(pagesDir, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.mdx'))
    .sort()
    .map((name) => readPage(join(folder, name).split(sep).join('/')));
}

/** The ?raw imports of a page: the name of each import, then its file as a path below docs/. */
export function rawImports(page: Page): Map<string, string> {
  const imports = new Map<string, string>();
  const lines = page.text.split('\n').filter((line) => line.includes('?raw'));
  for (const line of lines) {
    const match = /^import (\w+) from '([^']+)\?raw';$/.exec(line.trim());
    if (match === null) throw new Error(`${page.path}: unknown form of a ?raw import: ${line}`);
    const file = resolve(join(pagesDir, dirname(page.path)), match[2] ?? '');
    imports.set(match[1] ?? '', relative(docsDir, file).split(sep).join('/'));
  }
  return imports;
}

/** Each <Code /> tag of a page, with its title and the files of its code expression. */
export function codeBlocks(page: Page): PageCode[] {
  const imports = rawImports(page);
  const tags = [...page.text.matchAll(/<Code\s[^>]*\/>/g)].map((match) => match[0]);
  const count = page.text.match(/<Code\b/g)?.length ?? 0;
  if (tags.length !== count) throw new Error(`${page.path}: a <Code> tag is not of the form <Code ... />.`);

  return tags.map((tag) => {
    const code = /\scode=\{([^}]*)\}/.exec(tag)?.[1];
    if (code === undefined) throw new Error(`${page.path}: a <Code> tag has no code={...}: ${tag}`);
    const repoPaths = code.split('+').map((term) => {
      // The forms that the pages use: name, and name.trimEnd().
      const name = /^(\w+)(?:\.trimEnd\(\))?$/.exec(term.trim())?.[1];
      if (name === undefined) throw new Error(`${page.path}: unknown form of a code expression: ${code}`);
      const repoPath = imports.get(name);
      if (repoPath === undefined) throw new Error(`${page.path}: ${name} is not a ?raw import: ${tag}`);
      return repoPath;
    });
    return { title: /\stitle="([^"]*)"/.exec(tag)?.[1], repoPaths };
  });
}

/** The content of each ```ts code block of a page, in page order, without the indent of the block. */
export function tsBlocks(page: Page): string[] {
  return [...page.text.matchAll(/^( *)```ts\n([\s\S]*?)^\1```$/gm)].map((match) => {
    const indent = match[1] ?? '';
    return (match[2] ?? '')
      .split('\n')
      .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
      .join('\n');
  });
}
