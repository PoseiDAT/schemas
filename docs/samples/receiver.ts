import type { TestContext } from 'node:test';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { makeReaderFolder, recordMode } from './harness.ts';
import type { ReaderFolder } from './harness.ts';
import { lessonFiles, putReaderFiles } from './reader-files.ts';

// Starts the receiver of the lesson "Build a small receiver" for a test.

/** The journal files of the lesson: the reader copies journal.json into the folder journals. */
const lessonJournals: Readonly<Record<string, string>> = {
  'journal.json': 'examples/core/journal/minimal.json',
};

/**
 * The reader's folder after lesson 5, with the journal files in journals/.
 * `journals` maps a file name in journals/ to a path below docs/.
 */
export function receiverFolder(journals: Readonly<Record<string, string>> = lessonJournals): ReaderFolder {
  const folder = makeReaderFolder();
  putReaderFiles(folder, lessonFiles, Object.keys(lessonFiles));
  for (const [name, repoPath] of Object.entries(journals)) folder.put(`journals/${name}`, repoPath);
  return folder;
}

/** A free port. With `fixed`, record mode uses port 3000, because the page shows it. */
export async function receiverPort(fixed = true): Promise<number> {
  if (recordMode && fixed) return 3000;
  const probe = createServer();
  // The same host as the receiver, so that the port is free for the same address.
  await new Promise<void>((resolveListen) => probe.listen(0, 'localhost', resolveListen));
  const address = probe.address();
  await new Promise<void>((resolveClose) => probe.close(() => resolveClose()));
  if (address === null || typeof address === 'string') throw new Error('No free port.');
  return address.port;
}

export interface Answer {
  status: number;
  body: string;
}

export interface Receiver {
  folder: ReaderFolder;
  url: string;
  /** Posts a body to /journals/entries as `curl --data` does. Returns the status and the body text. */
  post(body: string): Promise<Answer>;
  /** Posts a file of the reader's folder. */
  send(readerPath: string): Promise<Answer>;
  get(path: string): Promise<Answer>;
  delete(path: string): Promise<Answer>;
  stdout(): string;
}

/**
 * Starts the receiver in a reader folder. Stops it and removes the folder after the test.
 * `journals` replaces the journal files of the lesson. `fixedPort: false` takes a free port also in record mode.
 */
export async function startReceiver(t: TestContext, options: { journals?: Record<string, string>; fixedPort?: boolean } = {}): Promise<Receiver> {
  const folder = receiverFolder(options.journals);
  // dispose() kills a server that still runs. stop() waits until it has stopped.
  t.after(() => folder.dispose());
  const port = await receiverPort(options.fixedPort ?? true);
  const server = await folder.start('server.ts', { PORT: String(port) });
  t.after(() => server.stop());
  const url = `http://localhost:${port}`;
  const answer = async (response: Response): Promise<Answer> => ({ status: response.status, body: await response.text() });
  const post = async (body: string): Promise<Answer> =>
    answer(await fetch(`${url}/journals/entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
  return {
    folder,
    url,
    post,
    send: (readerPath) => post(readFileSync(join(folder.dir, readerPath), 'utf8')),
    get: async (path) => answer(await fetch(`${url}${path}`)),
    delete: async (path) => answer(await fetch(`${url}${path}`, { method: 'DELETE' })),
    stdout: () => server.stdout(),
  };
}
