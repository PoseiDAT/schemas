import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceDiffers } from './harness.ts';

/** Runs git in `dir` without the signing settings of the user. */
function git(dir: string, args: string[]): void {
  const settings = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false'];
  execFileSync('git', [...settings, ...args], { cwd: dir, stdio: 'ignore' });
}

test('sourceDiffers compares the release tag with the working tree of src/', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'poseidat-source-differs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'schema.json'), '{}\n');
  writeFileSync(join(dir, 'README.md'), 'Release\n');
  git(dir, ['init', '--quiet']);
  git(dir, ['add', '.']);
  git(dir, ['commit', '--quiet', '-m', 'release']);
  git(dir, ['tag', 'v1.0.0']);

  assert.equal(sourceDiffers('v1.0.0', dir), false);

  // A change outside src/ does not count.
  writeFileSync(join(dir, 'README.md'), 'Changed\n');
  assert.equal(sourceDiffers('v1.0.0', dir), false);

  // A change in src/ that is not committed counts.
  writeFileSync(join(dir, 'src', 'schema.json'), '{"type":"object"}\n');
  assert.equal(sourceDiffers('v1.0.0', dir), true);
});

test('sourceDiffers stops for a ref that does not exist', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'poseidat-source-differs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, ['init', '--quiet']);

  assert.throws(() => sourceDiffers('v9.9.9', dir), /git diff stopped with status/);
});
