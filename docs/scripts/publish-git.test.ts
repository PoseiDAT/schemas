import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commitAndPush } from './publish-git.ts';

// The tests run with a git configuration of their own, so the machine configuration (signing, hooks, templates) cannot break them.
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_NOSYSTEM };

beforeEach(() => {
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  process.env.GIT_CONFIG_NOSYSTEM = '1';
});

afterEach(() => {
  for (const [name, value] of [['GIT_CONFIG_GLOBAL', saved.global], ['GIT_CONFIG_NOSYSTEM', saved.system]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

function git(cwd: string, ...args: string[]): string {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=gh-pages'];
  return execFileSync('git', [...identity, ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

interface Fixture { base: string; bare: string; pagesDir: string; clone: (name: string) => string }

function withFixture(run: (fixture: Fixture) => void): void {
  const base = mkdtempSync(join(tmpdir(), 'publish-git-'));
  try {
    const bare = join(base, 'origin.git');
    const seed = join(base, 'seed');
    git(base, 'init', '--bare', bare);
    git(base, 'init', seed);
    git(seed, 'checkout', '-B', 'gh-pages');
    writeFileSync(join(seed, 'first.txt'), 'first\n');
    git(seed, 'add', '-A');
    git(seed, 'commit', '-m', 'first');
    git(seed, 'push', bare, 'gh-pages');
    const clone = (name: string): string => {
      const dir = join(base, name);
      git(base, 'clone', '--branch', 'gh-pages', bare, dir);
      return dir;
    };
    run({ base, bare, pagesDir: clone('pages'), clone });
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

const head = (bare: string): string => git(bare, 'rev-parse', 'gh-pages').trim();
const files = (bare: string): string[] => git(bare, 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n').filter(Boolean);

function pushForeignCommit(other: string, bare: string, attempt: number): void {
  writeFileSync(join(other, `other-${attempt}.txt`), 'other\n');
  git(other, 'add', '-A');
  git(other, 'commit', '-m', `foreign ${attempt}`);
  git(other, 'pull', '--rebase', 'origin', 'gh-pages');
  git(other, 'push', bare, 'HEAD:gh-pages');
}

test('a change is committed and pushed', () => {
  withFixture(({ bare, pagesDir }) => {
    const result = commitAndPush({
      pagesDir, branch: 'gh-pages', message: 'publish next from abc',
      apply: () => writeFileSync(join(pagesDir, 'new.txt'), 'new\n'),
    });
    assert.equal(result, 'pushed');
    assert.equal(git(bare, 'log', '-1', '--format=%s%n%an', 'gh-pages'), 'publish next from abc\ngithub-actions[bot]\n');
    assert.ok(files(bare).includes('new.txt'));
  });
});

test('no change gives unchanged and pushes nothing', () => {
  withFixture(({ bare, pagesDir }) => {
    const before = head(bare);
    const result = commitAndPush({ pagesDir, branch: 'gh-pages', message: 'nothing', apply: () => undefined });
    assert.equal(result, 'unchanged');
    assert.equal(head(bare), before);
  });
});

test('a rejected push is retried on top of the new remote head', () => {
  withFixture(({ bare, pagesDir, clone }) => {
    const other = clone('other');
    let applied = 0;
    const result = commitAndPush({
      pagesDir, branch: 'gh-pages', message: 'publish next from abc',
      apply: () => {
        applied++;
        writeFileSync(join(pagesDir, 'mine.txt'), 'mine\n');
      },
      beforePush: (attempt) => {
        if (attempt === 1) {
          mkdirSync(join(other, 'other'));
          writeFileSync(join(other, 'other', 'file.txt'), 'other\n');
          git(other, 'add', '-A');
          git(other, 'commit', '-m', 'foreign');
          git(other, 'push', bare, 'HEAD:gh-pages');
        }
      },
    });
    assert.equal(result, 'pushed');
    assert.equal(applied, 2);
    assert.deepEqual(files(bare).sort(), ['first.txt', 'mine.txt', 'other/file.txt']);
    assert.equal(git(bare, 'rev-list', '--merges', '--count', 'gh-pages').trim(), '0');
    assert.equal(git(bare, 'log', '--format=%s', 'gh-pages'), 'publish next from abc\nforeign\nfirst\n');
  });
});

test('all tries rejected throws', () => {
  withFixture(({ bare, pagesDir, clone }) => {
    const other = clone('other');
    assert.throws(
      () => commitAndPush({
        pagesDir, branch: 'gh-pages', message: 'publish next from abc', tries: 2,
        apply: () => writeFileSync(join(pagesDir, 'mine.txt'), 'mine\n'),
        beforePush: (attempt) => {
          pushForeignCommit(other, bare, attempt);
        },
      }),
      /2 tries/,
    );
    assert.ok(!git(bare, 'log', '--format=%s', 'gh-pages').includes('publish next from abc'));
  });
});

test('the default is five tries', () => {
  withFixture(({ bare, pagesDir, clone }) => {
    const other = clone('other');
    let applied = 0;
    assert.throws(
      () => commitAndPush({
        pagesDir, branch: 'gh-pages', message: 'publish next from abc',
        apply: () => {
          applied++;
          writeFileSync(join(pagesDir, 'mine.txt'), 'mine\n');
        },
        beforePush: (attempt) => {
          pushForeignCommit(other, bare, attempt);
        },
      }),
      /5 tries/,
    );
    assert.equal(applied, 5);
  });
});

test('a nested git repository is refused and nothing is pushed', () => {
  withFixture(({ bare, pagesDir }) => {
    const before = head(bare);
    assert.throws(
      () => commitAndPush({
        pagesDir, branch: 'gh-pages', message: 'publish next from abc',
        apply: () => {
          const nested = join(pagesDir, 'next', 'inner');
          mkdirSync(nested, { recursive: true });
          git(nested, 'init');
          writeFileSync(join(nested, 'file.txt'), 'inner\n');
          git(nested, 'add', '-A');
          git(nested, 'commit', '-m', 'inner');
        },
      }),
      /nested git repository: next\/inner/,
    );
    assert.equal(head(bare), before);
    assert.equal(git(pagesDir, 'rev-parse', 'HEAD').trim(), before);
  });
});

test('a symbolic link is refused and nothing is pushed', () => {
  withFixture(({ bare, pagesDir }) => {
    const before = head(bare);
    assert.throws(
      () => commitAndPush({
        pagesDir, branch: 'gh-pages', message: 'publish next from abc',
        apply: () => symlinkSync('first.txt', join(pagesDir, 'link.txt')),
      }),
      /symbolic link: link\.txt/,
    );
    assert.equal(head(bare), before);
    assert.equal(git(pagesDir, 'rev-parse', 'HEAD').trim(), before);
  });
});

test('an error of apply passes through and nothing is pushed', () => {
  withFixture(({ bare, pagesDir }) => {
    const before = head(bare);
    const failure = new Error('apply failed');
    assert.throws(
      () => commitAndPush({ pagesDir, branch: 'gh-pages', message: 'x', apply: () => { throw failure; } }),
      (error) => error === failure,
    );
    assert.equal(head(bare), before);
  });
});

test('leftover files do not leak into the publication', () => {
  withFixture(({ bare, pagesDir }) => {
    writeFileSync(join(pagesDir, 'leftover.txt'), 'old\n');
    commitAndPush({
      pagesDir, branch: 'gh-pages', message: 'publish next from abc',
      apply: () => writeFileSync(join(pagesDir, 'new.txt'), 'new\n'),
    });
    assert.ok(!files(bare).includes('leftover.txt'));
    assert.ok(!existsSync(join(pagesDir, 'leftover.txt')));
    assert.equal(readFileSync(join(pagesDir, 'new.txt'), 'utf8'), 'new\n');
  });
});
