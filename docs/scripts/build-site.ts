import { execFileSync } from 'node:child_process';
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
    if (a[i] !== b[i]) return a[i]! - b[i]!;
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
    if (argv[i] === '--release-ref' && argv[i + 1] !== undefined) {
      releaseRef = argv[++i]!;
    } else {
      throw new Error(`Unknown argument: ${argv[i]}. Usage: node scripts/build-site.ts [--release-ref <ref>]`);
    }
  }
  return { releaseRef };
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

function envWithout(name: string): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env[name];
  return env;
}

function hasDocsProject(ref: string): boolean {
  try {
    run('git', ['cat-file', '-e', `${ref}:docs/astro.config.mjs`], repoDir);
    return true;
  } catch {
    return false;
  }
}

function buildReleaseFromWorktree(ref: string): void {
  const worktreeDir = join(mkdtempSync(join(tmpdir(), 'poseidat-release-')), 'tree');
  try {
    run('git', ['worktree', 'add', '--detach', worktreeDir, ref], repoDir);
    const worktreeDocs = join(worktreeDir, 'docs');
    const env = envWithout('DOCS_VARIANT');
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

function buildReleaseFromWorkingTree(ref: string | null): void {
  console.log(`Release ref ${ref} has no docs project. Building / from the working tree.`);
  rmSync(distDir, { recursive: true, force: true });
  runVisible('npm', ['run', 'build'], docsDir, envWithout('DOCS_VARIANT'));
  renameSync(distDir, siteDir);
}

function buildNext(): void {
  rmSync(distDir, { recursive: true, force: true });
  runVisible('npm', ['run', 'build'], docsDir, { ...process.env, DOCS_VARIANT: 'next' });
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

  rmSync(siteDir, { recursive: true, force: true });
  if (releaseRef !== null && hasDocsProject(releaseRef)) {
    buildReleaseFromWorktree(releaseRef);
  } else {
    buildReleaseFromWorkingTree(releaseRef);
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
