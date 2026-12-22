import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Runs the samples of the tutorials in a folder like the reader's folder.
// Normal mode links the package of this repository. Record mode installs the
// packed release, as a reader does, and writes the output files.

const docsDir = resolve(import.meta.dirname, '..');
const repoDir = resolve(docsDir, '..');
const startTimeoutMs = 10000;

export const recordMode = process.env.LESSON_RECORD === '1';

export interface RunResult {
  stdout: string;
  stderr: string;
  status: number;
}

export interface ReaderFolder {
  dir: string;
  put(readerPath: string, repoPath: string): void;
  write(readerPath: string, content: string): void;
  remove(readerPath: string): void;
  /** Runs a file of the folder with Node.js. `args` are the arguments after the file, as the reader types them. */
  run(file: string, options?: { cwd?: string; env?: Record<string, string>; args?: string[] }): RunResult;
  start(file: string, env?: Record<string, string>): Promise<{ stop(): Promise<void>; stdout(): string }>;
  dispose(): void;
}

/** Makes Ajv 7 text, Ajv 8 text, Windows line ends and random ports equal. */
export function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\bshould\b/g, 'must')
    .replace(/localhost:\d+/g, 'localhost:3000');
}

const matched = new Set<string>();

/** In record mode, writes `actual` to the output file. Otherwise compares it with the file. */
export function matchOutput(actual: string, outputPath: string): void {
  matched.add(outputPath);
  const path = resolve(docsDir, outputPath);
  if (recordMode) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, actual);
    return;
  }
  assert.equal(normalize(actual), normalize(readFileSync(path, 'utf8')));
}

/** The output paths that matchOutput got in this process, in the form below docs/. */
export function matchedOutputs(): string[] {
  return [...matched];
}

/** True if src/ in `dir` differs from the release `ref`. */
export function sourceDiffers(ref: string, dir: string = repoDir): boolean {
  const diff = spawnSync('git', ['diff', '--quiet', ref, '--', 'src'], { cwd: dir, encoding: 'utf8' });
  if (diff.status === 0) return false;
  if (diff.status === 1) return true;
  throw new Error(`git diff stopped with status ${diff.status}.\n${diff.stderr}`);
}

let recordBaseDir: string | null = null;

/** Installs the packed package once per process into a base folder. Returns that folder. */
function recordBase(): string {
  if (recordBaseDir !== null) return recordBaseDir;
  const tags = git(['tag', '--list', 'v*']).split('\n').filter((tag) => tag !== '');
  const release = pickReleaseRef(tags);
  if (release === null) throw new Error('No release tag found. Record mode needs the released package.');
  if (sourceDiffers(release)) throw new Error('src/ differs from the latest release. Record mode needs the released package.');

  const base = mkdtempSync(join(tmpdir(), 'poseidat-lesson-base-'));
  process.on('exit', () => rmSync(base, { recursive: true, force: true }));
  const packDir = join(base, 'pack');
  mkdirSync(packDir);
  const packed = JSON.parse(npm(['pack', '--ignore-scripts', '--json', '--pack-destination', packDir], repoDir)) as { filename: string }[];
  const filename = packed[0]?.filename;
  if (filename === undefined) throw new Error('npm pack did not name a package file.');
  const tarball = join(packDir, filename);

  const project = join(base, 'project');
  mkdirSync(project);
  npm(['init', '-y'], project);
  npm(['pkg', 'set', 'type=module'], project);
  npm(['install', tarball], project);
  recordBaseDir = project;
  return project;
}

/** Returns the highest `v<major>.<minor>.<patch>` tag. Other tags, such as pre-releases, are ignored. */
function pickReleaseRef(tags: string[]): string | null {
  let best: { tag: string; parts: number[] } | null = null;
  for (const tag of tags) {
    const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
    if (match === null) continue;
    const parts = [Number(match[1]), Number(match[2]), Number(match[3])];
    const higher = best === null || compareParts(parts, best.parts) > 0;
    if (higher) best = { tag, parts };
  }
  return best === null ? null : best.tag;
}

function compareParts(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: repoDir, encoding: 'utf8' });
}

function npm(args: string[], cwd: string): string {
  return execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Makes an empty project folder in which `@poseidat/schemas` is installed. */
export function makeReaderFolder(): ReaderFolder {
  if (!existsSync(join(repoDir, 'lib', 'index.js'))) throw new Error('Run "npm ci" in the repository root first.');
  const base = recordMode ? recordBase() : null;
  const dir = mkdtempSync(join(tmpdir(), 'poseidat-lesson-'));
  if (base === null) {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2) + '\n');
    mkdirSync(join(dir, 'node_modules', '@poseidat'), { recursive: true });
    symlinkSync(repoDir, join(dir, 'node_modules', '@poseidat', 'schemas'), 'dir');
  } else {
    copyFileSync(join(base, 'package.json'), join(dir, 'package.json'));
    symlinkSync(join(base, 'node_modules'), join(dir, 'node_modules'), 'dir');
  }

  const children = new Set<ChildProcess>();
  const inFolder = (readerPath: string): string => join(dir, readerPath);

  return {
    dir,
    put(readerPath, repoPath) {
      mkdirSync(dirname(inFolder(readerPath)), { recursive: true });
      copyFileSync(resolve(docsDir, repoPath), inFolder(readerPath));
    },
    write(readerPath, content) {
      mkdirSync(dirname(inFolder(readerPath)), { recursive: true });
      writeFileSync(inFolder(readerPath), content);
    },
    remove(readerPath) {
      rmSync(inFolder(readerPath));
    },
    run(file, options = {}) {
      const result = spawnSync(process.execPath, [inFolder(file), ...(options.args ?? [])], {
        cwd: options.cwd ?? dir,
        env: { ...process.env, ...options.env },
        encoding: 'utf8',
      });
      if (result.error !== undefined) throw result.error;
      return { stdout: result.stdout, stderr: result.stderr, status: result.status ?? -1 };
    },
    start(file, env = {}) {
      const child = spawn(process.execPath, [inFolder(file)], {
        cwd: dir,
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      children.add(child);
      const exited = new Promise<void>((resolveExit) => {
        child.once('exit', () => {
          children.delete(child);
          resolveExit();
        });
      });
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });
      const handle = {
        async stop(): Promise<void> {
          if (child.exitCode === null && child.signalCode === null) child.kill();
          await exited;
        },
        stdout(): string {
          return stdout;
        },
      };

      return new Promise((resolveStart, rejectStart) => {
        const timer = setTimeout(() => {
          child.kill();
          rejectStart(new Error(`${file} did not print "Listening on " within ${startTimeoutMs} ms.\n${stderr}`));
        }, startTimeoutMs);
        child.stdout.on('data', (chunk: string) => {
          stdout += chunk;
          const completeLines = stdout.split('\n').slice(0, -1);
          if (completeLines.some((line) => line.startsWith('Listening on '))) {
            clearTimeout(timer);
            resolveStart(handle);
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          rejectStart(new Error(`${file} stopped with status ${code} before it printed "Listening on ".\n${stderr}`));
        });
      });
    },
    dispose() {
      for (const child of children) child.kill();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
