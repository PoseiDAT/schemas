import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { publishNext, publishRelease } from './publish-site.ts';

const RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

/** Splits a release tag such as `v0.2.1` into its version `0.2.1` and its line `0.2`. Throws for any other text. */
export function parseReleaseTag(tag: string): { tag: string; version: string; line: string } {
  const match = RELEASE_TAG.exec(tag);
  if (match === null) throw new Error(`Not a release tag: ${JSON.stringify(tag)}. A release tag looks like v0.2.1.`);
  return { tag, version: `${match[1]}.${match[2]}.${match[3]}`, line: `${match[1]}.${match[2]}` };
}

/** The release that a package version leads to: `0.3.0-next.1` on the branch next gives `0.3.0`. */
export function plannedRelease(packageVersion: string): string {
  // Removes the prerelease part: the first hyphen and everything after it.
  return parseReleaseTag(`v${packageVersion.replace(/-.*$/, '')}`).version;
}

/** Puts the base path in front of root-absolute `href` and `src` values, unless they already have it. */
export function prefixBase(html: string, base: string): string {
  const bare = base.replace(/^\//, '');
  return html.replace(/\b(href|src)="\/(?!\/)([^"]*)"/g, (whole, attr: string, rest: string) =>
    rest.startsWith(bare) ? whole : `${attr}="${base}${rest}"`,
  );
}

export type BuildArgs =
  | { mode: 'next'; out: string }
  | { mode: 'release'; ref: string; out: string }
  | { mode: 'preview' };

const USAGE =
  'Usage: node scripts/build-site.ts next --out <dir> | release --ref <tag> --out <dir> | preview';

/** Reads `--name value` pairs. Throws for a flag that is not allowed or has no value. */
function readFlags(argv: string[], allowed: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i] ?? '';
    if (!allowed.includes(name)) throw new Error(`Unknown argument: ${name}. ${USAGE}`);
    const value = argv[++i];
    if (value === undefined || value === '') throw new Error(`${name} needs a value. ${USAGE}`);
    flags[name] = value;
  }
  return flags;
}

export function parseArgs(argv: string[]): BuildArgs {
  const [mode, ...rest] = argv;
  if (mode === 'preview') {
    if (rest.length > 0) throw new Error(`preview takes no argument. ${USAGE}`);
    return { mode };
  }
  if (mode === 'next') {
    const out = readFlags(rest, ['--out'])['--out'];
    if (out === undefined) throw new Error(`next needs --out. ${USAGE}`);
    return { mode, out };
  }
  if (mode === 'release') {
    const flags = readFlags(rest, ['--ref', '--out']);
    const ref = flags['--ref'];
    const out = flags['--out'];
    if (ref === undefined || out === undefined) throw new Error(`release needs --ref and --out. ${USAGE}`);
    parseReleaseTag(ref);
    return { mode, ref, out };
  }
  throw new Error(`Unknown or missing mode. ${USAGE}`);
}

// ---- main flow ----

const docsDir = resolve(import.meta.dirname, '..');
const repoDir = resolve(docsDir, '..');
const siteDir = join(docsDir, 'site');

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

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

function prefixLinks(dir: string, base: string): void {
  for (const file of htmlFiles(dir)) {
    const html = readFileSync(file, 'utf8');
    const prefixed = prefixBase(html, base);
    if (prefixed !== html) writeFileSync(file, prefixed);
  }
}

/**
 * Runs one site build in `projectDocsDir` and moves `dist/` to `target`.
 * `base` is null for the root variant. The variables of the environment
 * contract are set here and nowhere else.
 */
function buildVariant(projectDocsDir: string, base: string | null, version: string | null, target: string): void {
  const env = envWithout('DOCS_BASE', 'DOCS_VERSION');
  if (base !== null) env.DOCS_BASE = base;
  if (version !== null) env.DOCS_VERSION = version;
  const dist = join(projectDocsDir, 'dist');
  rmSync(dist, { recursive: true, force: true });
  runVisible('npm', ['run', 'build'], projectDocsDir, env);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, '..'), { recursive: true });
  // Copy, not rename: `target` can be on another file system than `dist`.
  cpSync(dist, target, { recursive: true });
  rmSync(dist, { recursive: true, force: true });
  if (base !== null) prefixLinks(target, base);
}

function buildNext(out: string): void {
  buildVariant(docsDir, '/next/', null, join(out, 'next'));
}

function buildLine(projectDocsDir: string, line: string, version: string, out: string): void {
  buildVariant(projectDocsDir, `/${line}/`, version, join(out, 'line'));
}

/**
 * Builds the root variant and the line variant of a release from a git worktree
 * of its tag, with the scripts of that tag, not of this checkout. The worktree
 * is removed in every outcome.
 */
function buildRelease(ref: string, out: string): string {
  const { tag, version, line } = parseReleaseTag(ref);
  if (!probe(['rev-parse', '--verify', '--quiet', `${tag}^{commit}`])) {
    throw new Error(`Release tag ${tag} does not exist in this repository.`);
  }
  if (!probe(['cat-file', '-e', `${tag}:docs/astro.config.mjs`])) {
    throw new Error(`Release tag ${tag} holds no docs project.`);
  }
  const worktreeDir = join(mkdtempSync(join(tmpdir(), 'poseidat-release-')), 'tree');
  try {
    run('git', ['worktree', 'add', '--detach', worktreeDir, tag], repoDir);
    const worktreeDocs = join(worktreeDir, 'docs');
    runVisible('npm', ['ci'], worktreeDocs, envWithout('DOCS_BASE', 'DOCS_VERSION'));
    buildVariant(worktreeDocs, null, null, join(out, 'root'));
    buildLine(worktreeDocs, line, version, out);
  } finally {
    try {
      run('git', ['worktree', 'remove', '--force', worktreeDir], repoDir);
    } catch {
      // The worktree was never added.
    }
    run('git', ['worktree', 'prune'], repoDir);
    rmSync(join(worktreeDir, '..'), { recursive: true, force: true });
  }
  return version;
}

/** Builds the complete published tree of the working tree into `docs/site/`. */
function buildPreview(): void {
  const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8')) as { version: string };
  const packageVersion = plannedRelease(pkg.version);
  const versions = packageVersion.startsWith('0.0.') ? [packageVersion] : ['0.0.0', packageVersion];
  const work = mkdtempSync(join(tmpdir(), 'poseidat-preview-'));
  try {
    rmSync(siteDir, { recursive: true, force: true });
    const rootBuild = join(work, 'root-build');
    buildVariant(docsDir, null, null, join(rootBuild, 'root'));
    for (const version of versions) {
      const { line } = parseReleaseTag(`v${version}`);
      const from = join(work, `from-${version}`);
      cpSync(join(rootBuild, 'root'), join(from, 'root'), { recursive: true });
      buildLine(docsDir, line, version, from);
      publishRelease(from, siteDir, version);
    }
    const nextFrom = join(work, 'from-next');
    buildNext(nextFrom);
    publishNext(nextFrom, siteDir);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === 'preview') {
    buildPreview();
    return;
  }
  const out = resolve(args.out);
  mkdirSync(out, { recursive: true });
  if (args.mode === 'next') {
    buildNext(out);
    return;
  }
  const version = buildRelease(args.ref, out);
  console.log(`version=${version}`);
  if (process.env.GITHUB_OUTPUT !== undefined && process.env.GITHUB_OUTPUT !== '') {
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
  }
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
