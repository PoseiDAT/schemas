import { execFileSync } from 'node:child_process';

export type PushResult = 'pushed' | 'unchanged';

export interface PushOptions {
  /** A git checkout whose remote 'origin' has the branch. */
  pagesDir: string;
  branch: string;
  message: string;
  /** Changes files in pagesDir. Called once per try. */
  apply: () => void;
  /** Default 5. */
  tries?: number;
  /** Test seam, called just before each push. */
  beforePush?: (attempt: number) => void;
}

const BOT_NAME = 'github-actions[bot]';
const BOT_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';

/** Runs git without a shell. The output is captured, so git's progress text does not reach the console. */
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function gitFailure(error: unknown): string {
  if (error instanceof Error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    if (typeof stderr === 'string' && stderr.trim() !== '') return stderr.trim();
    return error.message;
  }
  return String(error);
}

/** Starts from the head of the remote branch, applies the change, commits it and pushes it. A rejected push starts a new try. */
export function commitAndPush(options: PushOptions): PushResult {
  const { pagesDir, branch, message, apply, beforePush } = options;
  const tries = options.tries ?? 5;
  let lastFailure = '';

  for (let attempt = 1; attempt <= tries; attempt++) {
    git(pagesDir, ['fetch', 'origin', branch]);
    git(pagesDir, ['reset', '--hard', 'FETCH_HEAD']);
    git(pagesDir, ['clean', '-fdx']);
    apply();
    git(pagesDir, ['add', '-A']);
    try {
      git(pagesDir, ['diff', '--cached', '--quiet']);
      return 'unchanged';
    } catch {
      // Exit status 1 means there is a change to commit.
    }
    git(pagesDir, ['-c', `user.name=${BOT_NAME}`, '-c', `user.email=${BOT_EMAIL}`, 'commit', '-m', message]);
    beforePush?.(attempt);
    try {
      git(pagesDir, ['push', 'origin', `HEAD:${branch}`]);
      return 'pushed';
    } catch (error) {
      lastFailure = gitFailure(error);
    }
  }
  throw new Error(`The push to ${branch} failed after ${tries} tries. Last git error: ${lastFailure}`);
}
