import {
  appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { commitAndPush } from './publish-git.ts';

export interface LineEntry { line: string; version: string; path: string }
export interface VersionsFile { latest: string | null; lines: LineEntry[]; next?: { path: string } }

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const LINE_NAME = /^\d+\.\d+$/;

/** '0.2.1' -> { version: '0.2.1', line: '0.2', parts: [0, 2, 1] }. Throws for anything else. */
export function parseVersion(text: string): { version: string; line: string; parts: [number, number, number] } {
  const match = VERSION.exec(text);
  if (!match) throw new Error(`Not a version (expected major.minor.patch): "${text}"`);
  const parts: [number, number, number] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return { version: text, line: `${parts[0]}.${parts[1]}`, parts };
}

export function isReservedName(name: string): boolean {
  return name === 'next' || LINE_NAME.test(name) || name === 'versions.json' || name === 'CNAME' || name === '.nojekyll';
}

function compareLines(a: string, b: string): number {
  const [aMajor, aMinor] = a.split('.').map(Number);
  const [bMajor, bMinor] = b.split('.').map(Number);
  return aMajor - bMajor || aMinor - bMinor;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Absent file -> { latest: null, lines: [] }. Not JSON or wrong shape -> throws, message names versions.json. */
export function readVersions(pagesDir: string): VersionsFile {
  const file = join(pagesDir, 'versions.json');
  if (!existsSync(file)) return { latest: null, lines: [] };
  const bad = (why: string): Error => new Error(`versions.json is damaged: ${why}`);
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw bad('it is not JSON');
  }
  if (!isRecord(data)) throw bad('it is not an object');
  if (data.latest !== null && typeof data.latest !== 'string') throw bad('"latest" is not a string or null');
  if (!Array.isArray(data.lines)) throw bad('"lines" is not a list');
  const lines: LineEntry[] = data.lines.map((entry: unknown) => {
    if (
      !isRecord(entry) || typeof entry.line !== 'string' || typeof entry.version !== 'string' ||
      typeof entry.path !== 'string' || !LINE_NAME.test(entry.line) || !VERSION.test(entry.version)
    ) throw bad('a line entry has the wrong shape');
    return { line: entry.line, version: entry.version, path: entry.path };
  });
  const result: VersionsFile = { latest: data.latest, lines };
  if (data.next !== undefined) {
    if (!isRecord(data.next) || typeof data.next.path !== 'string') throw bad('"next" has the wrong shape');
    result.next = { path: data.next.path };
  }
  return result;
}

function requireFile(path: string, what: string): void {
  if (!existsSync(path)) throw new Error(`The build is missing ${what}: ${path}`);
}

/**
 * Throws for an entry named .git in any letter case and for a symbolic link, at any depth of <fromDir>/<folder>.
 * A git folder in the build can make git run a command in the publish job. The walk never follows a link.
 */
function refuseGitAndLinks(fromDir: string, folder: string): void {
  const visit = (path: string): void => {
    if (basename(path).toLowerCase() === '.git') throw new Error(`The build holds a git entry: ${path}`);
    const stats = lstatSync(join(fromDir, path));
    if (stats.isSymbolicLink()) throw new Error(`The build holds a symbolic link: ${path}`);
    if (stats.isDirectory()) {
      for (const name of readdirSync(join(fromDir, path))) visit(join(path, name));
    }
  };
  visit(folder);
}

function writeMeta(pagesDir: string, versions: VersionsFile): void {
  writeFileSync(join(pagesDir, 'versions.json'), `${JSON.stringify(versions, null, 2)}\n`);
  const marker = join(pagesDir, '.nojekyll');
  if (!existsSync(marker)) writeFileSync(marker, '');
}

/** Replaces <pagesDir>/next with <fromDir>/next and writes versions.json and .nojekyll. */
export function publishNext(fromDir: string, pagesDir: string): void {
  requireFile(join(fromDir, 'next', 'index.html'), 'next/index.html');
  refuseGitAndLinks(fromDir, 'next');
  const current = readVersions(pagesDir);
  const versions: VersionsFile = { latest: current.latest, lines: current.lines, next: { path: '/next/' } };

  mkdirSync(pagesDir, { recursive: true });
  rmSync(join(pagesDir, 'next'), { recursive: true, force: true });
  cpSync(join(fromDir, 'next'), join(pagesDir, 'next'), { recursive: true });
  writeMeta(pagesDir, versions);
}

/** Replaces the line folder with <fromDir>/line and, for the highest line, the root with <fromDir>/root. */
export function publishRelease(fromDir: string, pagesDir: string, version: string): { root: boolean } {
  const { line, parts } = parseVersion(version);
  requireFile(join(fromDir, 'line', 'index.html'), 'line/index.html');
  requireFile(join(fromDir, 'root', 'index.html'), 'root/index.html');
  const current = readVersions(pagesDir);

  const existing = current.lines.find((entry) => entry.line === line);
  if (existing) {
    const old = parseVersion(existing.version).parts;
    if (old[2] > parts[2]) throw new Error(`Version ${existing.version} is already published on line ${line}, so ${version} is older.`);
  }

  refuseGitAndLinks(fromDir, 'line');
  const root = current.lines.every((entry) => compareLines(line, entry.line) >= 0);
  const rootEntries = readdirSync(join(fromDir, 'root'));
  if (root) {
    refuseGitAndLinks(fromDir, 'root');
    for (const name of rootEntries) {
      if (isReservedName(name) && name !== '.nojekyll') {
        throw new Error(`The root build holds "${name}", which belongs to the gh-pages branch.`);
      }
      if (name.startsWith('.') && name !== '.nojekyll') {
        throw new Error(`The root build holds "${name}". A name that starts with a dot does not go to the root of the gh-pages branch.`);
      }
    }
  }

  const lines = current.lines.filter((entry) => entry.line !== line);
  lines.push({ line, version, path: `/${line}/` });
  lines.sort((a, b) => compareLines(b.line, a.line));
  const versions: VersionsFile = { latest: lines[0].line, lines };
  if (current.next) versions.next = current.next;

  mkdirSync(pagesDir, { recursive: true });
  rmSync(join(pagesDir, line), { recursive: true, force: true });
  cpSync(join(fromDir, 'line'), join(pagesDir, line), { recursive: true });
  if (root) {
    for (const name of readdirSync(pagesDir)) {
      if (!isReservedName(name) && name !== '.git') rmSync(join(pagesDir, name), { recursive: true, force: true });
    }
    for (const name of rootEntries) {
      if (name !== '.nojekyll') cpSync(join(fromDir, 'root', name), join(pagesDir, name), { recursive: true });
    }
    // The server behind poseidat.org reads /schema/ from the folder schemas/ of this branch.
    // Without this copy, the $id URLs of the schemas give a 404.
    const schemaDir = join(fromDir, 'root', 'schema');
    if (existsSync(schemaDir)) cpSync(schemaDir, join(pagesDir, 'schemas'), { recursive: true });
  }
  writeMeta(pagesDir, versions);
  return { root };
}

// ---- command line ----

export type PublishArgs =
  | { target: 'next'; from: string; pages: string; push: boolean; source?: string }
  | { target: 'release'; version: string; from: string; pages: string; push: boolean; source?: string };

const USAGE =
  'Usage: node scripts/publish-site.ts next --from <dir> --pages <dir> [--push --source <text>]\n' +
  '       node scripts/publish-site.ts release --version <x.y.z> --from <dir> --pages <dir> [--push --source <text>]';

/** Checks every argument and throws before any file or git operation. */
export function parsePublishArgs(argv: string[]): PublishArgs {
  const [target, ...rest] = argv;
  if (target === undefined) throw new Error(USAGE);
  if (target !== 'next' && target !== 'release') throw new Error(`Unknown target: ${target}. ${USAGE}`);

  const values: Record<string, string> = {};
  let push = false;
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === '--push') {
      push = true;
    } else if (flag === '--from' || flag === '--pages' || flag === '--version' || flag === '--source') {
      const value = rest[++i];
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value. ${USAGE}`);
      values[flag] = value;
    } else {
      throw new Error(`Unknown argument: ${flag}. ${USAGE}`);
    }
  }

  const from = values['--from'];
  const pages = values['--pages'];
  if (from === undefined) throw new Error(`--from is required. ${USAGE}`);
  if (pages === undefined) throw new Error(`--pages is required. ${USAGE}`);
  const source = values['--source'];
  if (push && source === undefined) throw new Error(`--source is required with --push. ${USAGE}`);
  if (!push && source !== undefined) throw new Error(`--source is allowed only with --push. ${USAGE}`);
  const common = push ? { from, pages, push, source } : { from, pages, push };

  if (target === 'next') {
    if (values['--version'] !== undefined) throw new Error(`--version is only for release. ${USAGE}`);
    return { target, ...common };
  }
  const version = values['--version'];
  if (version === undefined) throw new Error(`--version is required for release. ${USAGE}`);
  parseVersion(version);
  return { target, version, ...common };
}

/** The commit message on gh-pages: 'publish next from abc1234' or 'publish 0.2.1 from v0.2.1'. */
export function publishMessage(args: PublishArgs): string {
  if (args.source === undefined) throw new Error(`--source is required with --push. ${USAGE}`);
  const what = args.target === 'next' ? 'next' : args.version;
  return `publish ${what} from ${args.source}`;
}

function main(): void {
  const args = parsePublishArgs(process.argv.slice(2));
  const from = resolve(args.from);
  const pages = resolve(args.pages);
  const apply = (): void => {
    if (args.target === 'next') publishNext(from, pages);
    else publishRelease(from, pages, args.version);
  };

  let result: 'pushed' | 'unchanged' | 'written';
  if (args.push) {
    result = commitAndPush({ pagesDir: pages, branch: 'gh-pages', message: publishMessage(args), apply });
  } else {
    apply();
    result = 'written';
  }

  const line = `result=${result}`;
  console.log(line);
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile !== undefined && outputFile !== '') appendFileSync(outputFile, `${line}\n`);
}

// realpathSync: Node runs a script that is started through a symbolic link from its real path.
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === import.meta.filename) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
