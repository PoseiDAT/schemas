import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

function writeMeta(pagesDir: string, versions: VersionsFile): void {
  writeFileSync(join(pagesDir, 'versions.json'), `${JSON.stringify(versions, null, 2)}\n`);
  const marker = join(pagesDir, '.nojekyll');
  if (!existsSync(marker)) writeFileSync(marker, '');
}

/** Replaces <pagesDir>/next with <fromDir>/next and writes versions.json and .nojekyll. */
export function publishNext(fromDir: string, pagesDir: string): void {
  requireFile(join(fromDir, 'next', 'index.html'), 'next/index.html');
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

  const root = current.lines.every((entry) => compareLines(line, entry.line) >= 0);
  const rootEntries = readdirSync(join(fromDir, 'root'));
  if (root) {
    for (const name of rootEntries) {
      if ((isReservedName(name) && name !== '.nojekyll') || name === '.git') {
        throw new Error(`The root build holds "${name}", which belongs to the gh-pages branch.`);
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
  }
  writeMeta(pagesDir, versions);
  return { root };
}
