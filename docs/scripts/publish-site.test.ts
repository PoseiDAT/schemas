import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import {
  isReservedName, parsePublishArgs, parseVersion, publishMessage, publishNext, publishRelease, readVersions,
} from './publish-site.ts';

function put(dir: string, files: Record<string, string>): void {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
}

function tree(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(`${relative(dir, path)} = ${readFileSync(path, 'utf8')}`);
    }
  };
  walk(dir);
  return out.sort();
}

function withDirs(run: (fromDir: string, pagesDir: string) => void): void {
  const base = mkdtempSync(join(tmpdir(), 'publish-site-'));
  try {
    const fromDir = join(base, 'from');
    const pagesDir = join(base, 'pages');
    mkdirSync(fromDir);
    mkdirSync(pagesDir);
    run(fromDir, pagesDir);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

function release(fromDir: string, version: string, extraRoot: Record<string, string> = {}): void {
  rmSync(fromDir, { recursive: true, force: true });
  put(fromDir, {
    'line/index.html': `line ${version}`,
    'root/index.html': `root ${version}`,
    'root/schemas/a.json': `schema ${version}`,
    ...extraRoot,
  });
}

function versionsOf(pagesDir: string): unknown {
  return JSON.parse(readFileSync(join(pagesDir, 'versions.json'), 'utf8'));
}

test('parseVersion reads a version', () => {
  assert.deepEqual(parseVersion('0.2.1'), { version: '0.2.1', line: '0.2', parts: [0, 2, 1] });
});

test('parseVersion rejects anything else', () => {
  for (const text of ['v0.2.1', '0.2', '0.2.1-rc.1', '-x', '']) assert.throws(() => parseVersion(text));
});

test('isReservedName knows the names of the gh-pages branch', () => {
  for (const name of ['next', '0.1', '12.34', 'versions.json', 'CNAME', '.nojekyll']) assert.equal(isReservedName(name), true, name);
  for (const name of ['index.html', 'schema', '0.1.2', 'v0.1', '.git']) assert.equal(isReservedName(name), false, name);
});

test('readVersions gives an empty file for an absent versions.json', () => {
  withDirs((_from, pagesDir) => {
    assert.deepEqual(readVersions(pagesDir), { latest: null, lines: [] });
  });
});

test('readVersions throws for damaged content', () => {
  withDirs((_from, pagesDir) => {
    put(pagesDir, { 'versions.json': 'not json' });
    assert.throws(() => readVersions(pagesDir), /versions\.json/);
    put(pagesDir, { 'versions.json': '{"lines": "x"}' });
    assert.throws(() => readVersions(pagesDir), /versions\.json/);
  });
});

test('publishNext writes into an empty folder', () => {
  withDirs((fromDir, pagesDir) => {
    put(fromDir, { 'next/index.html': 'next 1' });
    publishNext(fromDir, pagesDir);
    assert.equal(readFileSync(join(pagesDir, 'next/index.html'), 'utf8'), 'next 1');
    assert.deepEqual(versionsOf(pagesDir), { latest: null, lines: [], next: { path: '/next/' } });
    assert.equal(readFileSync(join(pagesDir, '.nojekyll'), 'utf8'), '');
  });
});

test('publishNext replaces next completely and keeps the rest', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, { 'next/old.html': 'old', 'index.html': 'root', '0.1/index.html': 'line', CNAME: 'poseidat.org' });
    put(fromDir, { 'next/index.html': 'next 1' });
    publishNext(fromDir, pagesDir);
    assert.deepEqual(tree(pagesDir).filter((entry) => !entry.startsWith('versions.json') && !entry.startsWith('.nojekyll')), [
      '0.1/index.html = line',
      'CNAME = poseidat.org',
      'index.html = root',
      'next/index.html = next 1',
    ]);
  });
});

test('publishNext twice with the same build changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    put(fromDir, { 'next/index.html': 'next 1', 'next/a/b.html': 'b' });
    publishNext(fromDir, pagesDir);
    const before = tree(pagesDir);
    publishNext(fromDir, pagesDir);
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('publishNext keeps the lines of versions.json', () => {
  withDirs((fromDir, pagesDir) => {
    const lines = [{ line: '0.1', version: '0.1.1', path: '/0.1/' }];
    put(pagesDir, { 'versions.json': JSON.stringify({ latest: '0.1', lines }) });
    put(fromDir, { 'next/index.html': 'next 1' });
    publishNext(fromDir, pagesDir);
    assert.deepEqual(versionsOf(pagesDir), { latest: '0.1', lines, next: { path: '/next/' } });
  });
});

test('the first publishRelease replaces the old site and keeps the reserved names', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, {
      'index.html': 'old',
      'schemas/core/a.json': 'old',
      '.hidden': 'old',
      '.nojekyll': '',
      CNAME: 'poseidat.org',
      'next/index.html': 'next 1',
      '.git/HEAD': 'ref: refs/heads/gh-pages',
      'versions.json': JSON.stringify({ latest: null, lines: [], next: { path: '/next/' } }),
    });
    release(fromDir, '0.1.1');
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.1.1'), { root: true });
    const listing = tree(pagesDir);
    const versionsLine = listing.filter((entry) => entry.startsWith('versions.json'));
    assert.equal(versionsLine.length, 1);
    assert.deepEqual(listing.filter((entry) => !entry.startsWith('versions.json')), [
      '.git/HEAD = ref: refs/heads/gh-pages',
      '.nojekyll = ',
      '0.1/index.html = line 0.1.1',
      'CNAME = poseidat.org',
      'index.html = root 0.1.1',
      'next/index.html = next 1',
      'schemas/a.json = schema 0.1.1',
    ]);
    assert.deepEqual(versionsOf(pagesDir), {
      latest: '0.1',
      lines: [{ line: '0.1', version: '0.1.1', path: '/0.1/' }],
      next: { path: '/next/' },
    });
  });
});

test('publishRelease also writes the schema files of the root to schemas/', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.2.0', { 'root/schema/core/b.json': 'schema b' });
    publishRelease(fromDir, pagesDir, '0.2.0');
    assert.equal(readFileSync(join(pagesDir, 'schema/core/b.json'), 'utf8'), 'schema b');
    assert.equal(readFileSync(join(pagesDir, 'schemas/core/b.json'), 'utf8'), 'schema b');
  });
});

test('no page or file at the root of the site has a name that the server behind poseidat.org rewrites', () => {
  // The server changes every path that starts with /schema, so only the folder schema/ can have such a name.
  const rootNames = ['../public', '../src/content/docs'].flatMap((folder) => readdirSync(join(import.meta.dirname, folder)));
  assert.deepEqual(rootNames.filter((name) => name.startsWith('schema') && name !== 'schema'), []);
});

test('a patch on the same line replaces the line and the root', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.1.1');
    publishRelease(fromDir, pagesDir, '0.1.1');
    release(fromDir, '0.1.2');
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.1.2'), { root: true });
    assert.equal(readFileSync(join(pagesDir, '0.1/index.html'), 'utf8'), 'line 0.1.2');
    assert.equal(readFileSync(join(pagesDir, 'index.html'), 'utf8'), 'root 0.1.2');
    assert.deepEqual(versionsOf(pagesDir), { latest: '0.1', lines: [{ line: '0.1', version: '0.1.2', path: '/0.1/' }] });
  });
});

test('a new line leaves the older line alone', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.1.2');
    publishRelease(fromDir, pagesDir, '0.1.2');
    release(fromDir, '0.2.0');
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.2.0'), { root: true });
    assert.equal(readFileSync(join(pagesDir, '0.1/index.html'), 'utf8'), 'line 0.1.2');
    assert.equal(readFileSync(join(pagesDir, '0.2/index.html'), 'utf8'), 'line 0.2.0');
    assert.deepEqual(versionsOf(pagesDir), {
      latest: '0.2',
      lines: [
        { line: '0.2', version: '0.2.0', path: '/0.2/' },
        { line: '0.1', version: '0.1.2', path: '/0.1/' },
      ],
    });
  });
});

test('a patch on an older line leaves the root alone', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.1.2');
    publishRelease(fromDir, pagesDir, '0.1.2');
    release(fromDir, '0.2.0');
    publishRelease(fromDir, pagesDir, '0.2.0');
    release(fromDir, '0.1.3');
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.1.3'), { root: false });
    assert.equal(readFileSync(join(pagesDir, '0.1/index.html'), 'utf8'), 'line 0.1.3');
    assert.equal(readFileSync(join(pagesDir, 'index.html'), 'utf8'), 'root 0.2.0');
    const versions = versionsOf(pagesDir) as { latest: string; lines: { version: string }[] };
    assert.equal(versions.latest, '0.2');
    assert.deepEqual(versions.lines.map((entry) => entry.version), ['0.2.0', '0.1.3']);
  });
});

test('the order of lines is numeric', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.9.0');
    publishRelease(fromDir, pagesDir, '0.9.0');
    release(fromDir, '0.10.0');
    publishRelease(fromDir, pagesDir, '0.10.0');
    const versions = versionsOf(pagesDir) as { latest: string; lines: { line: string }[] };
    assert.equal(versions.latest, '0.10');
    assert.deepEqual(versions.lines.map((entry) => entry.line), ['0.10', '0.9']);
  });
});

test('an older version on its own line throws and changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.2.1');
    publishRelease(fromDir, pagesDir, '0.2.1');
    const before = tree(pagesDir);
    release(fromDir, '0.2.0');
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.2.0'), /0\.2\.1.*0\.2\.0/);
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('the same version again succeeds and changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.2.1');
    publishRelease(fromDir, pagesDir, '0.2.1');
    const before = tree(pagesDir);
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.2.1'), { root: true });
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('a root build with a reserved name throws and changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, { 'index.html': 'old', 'next/index.html': 'next 1', '.git/HEAD': 'ref' });
    const before = tree(pagesDir);
    release(fromDir, '0.3.0', { 'root/next/index.html': 'clash' });
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.3.0'), /next/);
    assert.deepEqual(tree(pagesDir), before);
    release(fromDir, '0.3.0', { 'root/0.5/index.html': 'clash' });
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.3.0'), /0\.5/);
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('a root build with a .git entry throws and changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, { 'index.html': 'old', '.git/HEAD': 'ref' });
    const before = tree(pagesDir);
    release(fromDir, '0.3.0', { 'root/.git': 'clash' });
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.3.0'), /\.git/);
    assert.deepEqual(tree(pagesDir), before);
  });
});

// A pages folder in which a release 0.3.0 replaces the root.
const startPages = {
  'index.html': 'old',
  'next/index.html': 'next 0',
  '0.1/index.html': 'line 0.1.0',
  '.git/HEAD': 'ref',
  'versions.json': JSON.stringify({ latest: '0.1', lines: [{ line: '0.1', version: '0.1.0', path: '/0.1/' }], next: { path: '/next/' } }),
};

const nextBuild = (fromDir: string, extra: Record<string, string> = {}): void => put(fromDir, { 'next/index.html': 'next 1', ...extra });
const publishNextOf = (fromDir: string, pagesDir: string): void => publishNext(fromDir, pagesDir);
const publishRelease030 = (fromDir: string, pagesDir: string): void => {
  publishRelease(fromDir, pagesDir, '0.3.0');
};

/** The publication throws a message that matches `message`, and the pages folder stays byte for byte as it was. */
function assertRefused(
  build: (fromDir: string) => void,
  publish: (fromDir: string, pagesDir: string) => void,
  message: RegExp,
): void {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, startPages);
    const before = tree(pagesDir);
    build(fromDir);
    assert.throws(() => publish(fromDir, pagesDir), message);
    assert.deepEqual(tree(pagesDir), before);
  });
}

const gitConfig = '[core]\n\tfsmonitor = touch pwned\n';

test('a .git folder at any depth of a build throws and changes nothing', () => {
  assertRefused((from) => nextBuild(from, { 'next/.git/config': gitConfig }), publishNextOf, /next\/\.git/);
  assertRefused((from) => nextBuild(from, { 'next/a/b/.git/config': gitConfig }), publishNextOf, /next\/a\/b\/\.git/);
  assertRefused((from) => release(from, '0.3.0', { 'line/.git/config': gitConfig }), publishRelease030, /line\/\.git/);
  assertRefused((from) => release(from, '0.3.0', { 'line/a/b/.git/config': gitConfig }), publishRelease030, /line\/a\/b\/\.git/);
  assertRefused((from) => release(from, '0.3.0', { 'root/a/.git/config': gitConfig }), publishRelease030, /root\/a\/\.git/);
  assertRefused((from) => release(from, '0.3.0', { 'root/a/b/.git/config': gitConfig }), publishRelease030, /root\/a\/b\/\.git/);
});

test('a .git file and a .git name in another letter case throw and change nothing', () => {
  assertRefused((from) => nextBuild(from, { 'next/a/.git': 'gitdir: /elsewhere' }), publishNextOf, /next\/a\/\.git/);
  assertRefused((from) => nextBuild(from, { 'next/a/.GIT/config': gitConfig }), publishNextOf, /next\/a\/\.GIT/);
  assertRefused((from) => release(from, '0.3.0', { 'line/.Git/config': gitConfig }), publishRelease030, /line\/\.Git/);
  assertRefused((from) => release(from, '0.3.0', { 'root/a/.GIT/config': gitConfig }), publishRelease030, /root\/a\/\.GIT/);
});

test('a symbolic link in a build throws and changes nothing', () => {
  const linkToFile = (folder: string) => (from: string): void => {
    symlinkSync(join(from, folder, 'index.html'), join(from, folder, 'link.html'));
  };
  const linkToFolder = (folder: string) => (from: string): void => {
    mkdirSync(join(from, folder, 'a'));
    symlinkSync(join(from, folder, 'a'), join(from, folder, 'b'));
  };
  for (const link of [linkToFile, linkToFolder]) {
    assertRefused((from) => { nextBuild(from); link('next')(from); }, publishNextOf, /next\/(link\.html|b)/);
    assertRefused((from) => { release(from, '0.3.0'); link('line')(from); }, publishRelease030, /line\/(link\.html|b)/);
    assertRefused((from) => { release(from, '0.3.0'); link('root')(from); }, publishRelease030, /root\/(link\.html|b)/);
  }
});

test('a build folder that is itself a symbolic link throws and changes nothing', () => {
  assertRefused((from) => {
    put(from, { 'real/index.html': 'next 1' });
    symlinkSync(join(from, 'real'), join(from, 'next'));
  }, publishNextOf, /symbolic link: next/);
});

test('a root build with a dot entry other than .nojekyll throws and changes nothing', () => {
  assertRefused((from) => release(from, '0.3.0', { 'root/.github/workflows/x.yml': 'x' }), publishRelease030, /\.github/);
  assertRefused((from) => release(from, '0.3.0', { 'root/.hidden': 'x' }), publishRelease030, /\.hidden/);
});

test('a root build with .nojekyll is published', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, startPages);
    release(fromDir, '0.3.0', { 'root/.nojekyll': '' });
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.3.0'), { root: true });
    assert.equal(readFileSync(join(pagesDir, 'index.html'), 'utf8'), 'root 0.3.0');
    assert.equal(readFileSync(join(pagesDir, '.nojekyll'), 'utf8'), '');
  });
});

test('a patch on an older line ignores the names in its root build', () => {
  withDirs((fromDir, pagesDir) => {
    release(fromDir, '0.1.2');
    publishRelease(fromDir, pagesDir, '0.1.2');
    release(fromDir, '0.2.0');
    publishRelease(fromDir, pagesDir, '0.2.0');
    release(fromDir, '0.1.3', { 'root/next/index.html': 'clash', 'root/0.5/index.html': 'clash', 'root/.github/x.yml': 'x' });
    assert.deepEqual(publishRelease(fromDir, pagesDir, '0.1.3'), { root: false });
    assert.equal(readFileSync(join(pagesDir, '0.1/index.html'), 'utf8'), 'line 0.1.3');
    assert.equal(readFileSync(join(pagesDir, 'index.html'), 'utf8'), 'root 0.2.0');
    assert.deepEqual(readdirSync(pagesDir).filter((name) => ['next', '0.5', '.github'].includes(name)), []);
  });
});

test('a versions.json with a wrong line entry or a wrong next stops both publications and stays as it is', () => {
  for (const content of [
    JSON.stringify({ latest: '0.1', lines: [{ line: '0.1', version: '0.1', path: '/0.1/' }] }),
    JSON.stringify({ latest: '0.1', lines: [{ line: '0.1', version: '0.1.0' }] }),
    JSON.stringify({ latest: null, lines: [], next: '/next/' }),
    JSON.stringify({ latest: null, lines: [], next: { url: '/next/' } }),
  ]) {
    withDirs((fromDir, pagesDir) => {
      put(pagesDir, { 'versions.json': content, 'index.html': 'old' });
      const before = tree(pagesDir);
      put(fromDir, { 'next/index.html': 'next', 'line/index.html': 'line', 'root/index.html': 'root' });
      assert.throws(() => publishNext(fromDir, pagesDir), /versions\.json.*(line entry|"next")/, content);
      assert.throws(() => publishRelease(fromDir, pagesDir, '0.1.0'), /versions\.json.*(line entry|"next")/, content);
      assert.deepEqual(tree(pagesDir), before);
    });
  }
});

test('a build without line or root index.html throws and changes nothing', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, { 'index.html': 'old', '.git/HEAD': 'ref' });
    const before = tree(pagesDir);
    put(fromDir, { 'root/index.html': 'root' });
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.3.0'), /line/);
    assert.deepEqual(tree(pagesDir), before);
    rmSync(fromDir, { recursive: true, force: true });
    put(fromDir, { 'line/index.html': 'line' });
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.3.0'), /root/);
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('a damaged versions.json stops both publications and stays as it is', () => {
  withDirs((fromDir, pagesDir) => {
    put(pagesDir, { 'versions.json': 'not json', 'index.html': 'old' });
    const before = tree(pagesDir);
    put(fromDir, { 'next/index.html': 'next', 'line/index.html': 'line', 'root/index.html': 'root' });
    assert.throws(() => publishNext(fromDir, pagesDir), /versions\.json/);
    assert.throws(() => publishRelease(fromDir, pagesDir, '0.1.0'), /versions\.json/);
    assert.deepEqual(tree(pagesDir), before);
  });
});

test('parsePublishArgs reads the next form', () => {
  assert.deepEqual(parsePublishArgs(['next', '--from', 'a', '--pages', 'b']), { target: 'next', from: 'a', pages: 'b', push: false });
  assert.deepEqual(
    parsePublishArgs(['next', '--from', 'a', '--pages', 'b', '--push', '--source', 'abc123']),
    { target: 'next', from: 'a', pages: 'b', push: true, source: 'abc123' },
  );
});

test('parsePublishArgs reads the release form', () => {
  assert.deepEqual(
    parsePublishArgs(['release', '--version', '0.2.1', '--from', 'a', '--pages', 'b']),
    { target: 'release', version: '0.2.1', from: 'a', pages: 'b', push: false },
  );
  assert.deepEqual(
    parsePublishArgs(['release', '--pages', 'b', '--from', 'a', '--version', '0.2.1', '--push', '--source', 'v0.2.1']),
    { target: 'release', version: '0.2.1', from: 'a', pages: 'b', push: true, source: 'v0.2.1' },
  );
});

test('parsePublishArgs rejects wrong input', () => {
  assert.throws(() => parsePublishArgs([]), /Usage/);
  assert.throws(() => parsePublishArgs(['other', '--from', 'a', '--pages', 'b']), /Unknown target/);
  assert.throws(() => parsePublishArgs(['next', '--from', 'a', '--pages', 'b', '--bogus']), /Unknown argument/);
  assert.throws(() => parsePublishArgs(['next', '--from', 'a', '--pages']), /--pages needs a value/);
  assert.throws(() => parsePublishArgs(['next', '--pages', 'b']), /--from is required/);
  assert.throws(() => parsePublishArgs(['next', '--from', 'a']), /--pages is required/);
  assert.throws(() => parsePublishArgs(['release', '--from', 'a', '--pages', 'b']), /--version is required/);
  assert.throws(() => parsePublishArgs(['release', '--version', 'v0.2.1', '--from', 'a', '--pages', 'b']), /Not a version/);
  assert.throws(() => parsePublishArgs(['next', '--version', '0.2.1', '--from', 'a', '--pages', 'b']), /only for release/);
  assert.throws(() => parsePublishArgs(['next', '--from', 'a', '--pages', 'b', '--push']), /--source is required/);
  assert.throws(() => parsePublishArgs(['next', '--from', 'a', '--pages', 'b', '--source', 'x']), /only with --push/);
});

test('publishMessage names the target and the source', () => {
  assert.equal(
    publishMessage(parsePublishArgs(['next', '--from', 'a', '--pages', 'b', '--push', '--source', 'abc1234'])),
    'publish next from abc1234',
  );
  assert.equal(
    publishMessage(parsePublishArgs(['release', '--version', '0.2.1', '--from', 'a', '--pages', 'b', '--push', '--source', 'v0.2.1'])),
    'publish 0.2.1 from v0.2.1',
  );
});

test('the script started through a symbolic link runs its main flow', () => {
  const base = mkdtempSync(join(tmpdir(), 'publish-site-link-'));
  try {
    const link = join(base, 'publish-site.ts');
    symlinkSync(join(import.meta.dirname, 'publish-site.ts'), link);
    const run = spawnSync(process.execPath, [link], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Usage/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
