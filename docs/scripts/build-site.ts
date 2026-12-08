import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

/** Returns the highest `v<major>.<minor>.<patch>` tag. Other tags, such as pre-releases, are ignored. */
export function pickReleaseRef(tags: string[]): string | null {
  let best: { tag: string; parts: number[] } | null = null;
  for (const tag of tags) {
    const match = VERSION_TAG.exec(tag);
    if (match === null) continue;
    const parts = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (best === null || compareParts(parts, best.parts) > 0) best = { tag, parts };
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

/** Puts the base path in front of root-absolute `href` and `src` values, unless they already have it. */
export function prefixBase(html: string, base: string): string {
  const bare = base.replace(/^\//, '');
  return html.replace(/\b(href|src)="\/(?!\/)([^"]*)"/g, (whole, attr: string, rest: string) =>
    rest.startsWith(bare) ? whole : `${attr}="${base}${rest}"`,
  );
}

export function parseArgs(argv: string[]): { releaseRef: string | null } {
  let releaseRef: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--release-ref') {
      const value = argv[++i];
      if (value === undefined || value === '') throw new Error('--release-ref needs a value, for example --release-ref v0.2.0');
      releaseRef = value;
    } else {
      throw new Error(`Unknown argument: ${argv[i]}. Usage: node scripts/build-site.ts [--release-ref <ref>]`);
    }
  }
  return { releaseRef };
}

export type ReleasePath = 'no-ref' | 'missing' | 'no-docs' | 'worktree';

/** Decides how to build `/`, from the ref and the results of the two git probes. */
export function chooseReleasePath(ref: string | null, exists: boolean, hasDocs: boolean): ReleasePath {
  if (ref === null) return 'no-ref';
  if (!exists) return 'missing';
  return hasDocs ? 'worktree' : 'no-docs';
}

// ---- main flow ----

const docsDir = resolve(import.meta.dirname, '..');
const repoDir = resolve(docsDir, '..');
const siteDir = join(docsDir, 'site');
const distDir = join(docsDir, 'dist');

function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env): string {
  return execFileSync(command, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function runVisible(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): void {
  execFileSync(command, args, { cwd, env, stdio: 'inherit' });
}

function envWithout(...names: string[]): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of names) delete env[name];
  return env;
}

function probe(args: string[]): boolean {
  return spawnSync('git', args, { cwd: repoDir, stdio: 'ignore' }).status === 0;
}

/**
 * Builds `/` from the docs project of the release ref, with the scripts of that
 * ref, not of this one. The contract: in `docs/` of the ref, `npm ci && npm run
 * build` must write `docs/dist/` for the base path `/`.
 */
function buildReleaseFromWorktree(ref: string): void {
  const worktreeDir = join(mkdtempSync(join(tmpdir(), 'poseidat-release-')), 'tree');
  try {
    run('git', ['worktree', 'add', '--detach', worktreeDir, ref], repoDir);
    const worktreeDocs = join(worktreeDir, 'docs');
    const env = envWithout('DOCS_BASE', 'DOCS_VERSION');
    runVisible('npm', ['ci'], worktreeDocs, env);
    runVisible('npm', ['run', 'build'], worktreeDocs, env);
    cpSync(join(worktreeDocs, 'dist'), siteDir, { recursive: true });
  } finally {
    try {
      run('git', ['worktree', 'remove', '--force', worktreeDir], repoDir);
    } catch {
      // The worktree was never added.
    }
    run('git', ['worktree', 'prune'], repoDir);
    rmSync(join(worktreeDir, '..'), { recursive: true, force: true });
  }
}

function buildReleaseFromWorkingTree(message: string): void {
  console.log(message);
  rmSync(distDir, { recursive: true, force: true });
  runVisible('npm', ['run', 'build'], docsDir, envWithout('DOCS_BASE', 'DOCS_VERSION'));
  renameSync(distDir, siteDir);
}

function buildNext(): void {
  rmSync(distDir, { recursive: true, force: true });
  runVisible('npm', ['run', 'build'], docsDir, { ...process.env, DOCS_BASE: '/next/' });
  renameSync(distDir, join(siteDir, 'next'));
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

function prefixNextLinks(): void {
  for (const file of htmlFiles(join(siteDir, 'next'))) {
    const html = readFileSync(file, 'utf8');
    const prefixed = prefixBase(html, '/next/');
    if (prefixed !== html) writeFileSync(file, prefixed);
  }
}

function main(): void {
  const { releaseRef: flagRef } = parseArgs(process.argv.slice(2));
  const tags = run('git', ['tag', '--list', 'v*'], repoDir).split('\n').filter((tag) => tag !== '');
  const releaseRef = flagRef ?? pickReleaseRef(tags);
  if (releaseRef !== null && releaseRef.startsWith('-')) {
    throw new Error(`Invalid release ref: ${releaseRef}`);
  }

  const exists = releaseRef !== null && probe(['rev-parse', '--verify', '--quiet', `${releaseRef}^{commit}`]);
  const hasDocs = exists && probe(['cat-file', '-e', `${releaseRef}:docs/astro.config.mjs`]);
  const path = chooseReleasePath(releaseRef, exists, hasDocs);
  if (path === 'missing') throw new Error(`Release ref ${releaseRef} does not exist in this repository.`);

  rmSync(siteDir, { recursive: true, force: true });
  if (path === 'worktree') {
    if (releaseRef === null) throw new Error('build-site.ts: the worktree path was chosen but there is no release ref.');
    buildReleaseFromWorktree(releaseRef);
  } else if (path === 'no-docs') {
    buildReleaseFromWorkingTree(`Release ref ${releaseRef} has no docs project. Building / from the working tree.`);
  } else {
    buildReleaseFromWorkingTree('No release tag found. Building / from the working tree.');
  }
  buildNext();
  prefixNextLinks();
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
