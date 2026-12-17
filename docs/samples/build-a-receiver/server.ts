import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { Journal } from '@poseidat/schemas';
import { entryFor } from './entry-classes.ts';
import { EntryStore } from './store.ts';
import type { Rule } from './store.ts';

const store = new EntryStore();
const port = Number(process.env.PORT ?? 3000);

// Stops the receiver with a message, before it starts to listen.
function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

// Returns the text as an object. Returns undefined if the text is not a JSON object.
function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    // The text is not JSON.
  }
  return undefined;
}

// J1. Administrative provisioning: no client can create a journal through the API.
// This receiver reads its journals at the start from the folder journals, next to this file.
function readJournalIds(folder: string): Set<string> {
  if (!existsSync(folder)) stop(`The folder ${folder} does not exist.`);
  const files = readdirSync(folder).filter((name) => name.endsWith('.json'));
  if (files.length === 0) stop(`The folder ${folder} has no .json file.`);

  const ids = new Set<string>();
  for (const name of files) {
    const path = join(folder, name);
    const journal = parseObject(readFileSync(path, 'utf8'));
    if (journal === undefined || new Journal(journal as never).validate().length > 0) stop(`${path} is not a valid journal.`);
    ids.add(journal.journal_id as string);
  }
  return ids;
}

const journalIds = readJournalIds(join(import.meta.dirname, 'journals'));

// Sends data as JSON with an indent of two spaces, so that a person can read it.
function send(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data, null, 2) + '\n');
}

// Sends an error answer: { code, message, error }. The code repeats the HTTP status.
function sendError(response: ServerResponse, status: number, message: string, error?: Record<string, unknown>): void {
  send(response, status, error === undefined ? { code: status, message } : { code: status, message, error });
}

// Refuses an entry. A refusal must identify the rule that it breaks.
// This receiver names the rule in error.rule. The key is a choice of this receiver.
// The store keeps each refused entry. Rule V4 recommends this for an entry that is not valid.
function refuse(
  response: ServerResponse,
  status: number,
  message: string,
  entry: unknown,
  error: { rule?: string; reason?: string; issues?: unknown[] },
): void {
  store.reject(entry, error.rule ?? error.reason ?? '', error.issues ?? []);
  sendError(response, status, message, error);
}

// Reads the complete body of a request as text.
async function readBody(request: IncomingMessage): Promise<string> {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) body += chunk;
  return body;
}

// The HTTP status and the message for each rule that the store applies.
const storeRefusals: Record<Rule, [number, string]> = {
  E3: [400, 'This revision of the entry is already stored.'],
  E4: [400, 'The revision is older than the newest stored revision of the entry.'],
  E5: [423, 'The entry is immutable. It accepts no further revision.'],
  E6: [409, 'The journal already has an entry of this type.'],
};

// POST /journals/entries: the checks run in this order, and the first refusal answers.
async function receiveEntry(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const body = await readBody(request);

  // V1. Schema validation: the body is one entry document, a JSON object.
  const entry = parseObject(body);
  if (entry === undefined) return refuse(response, 422, 'The body is not a JSON object.', body, { rule: 'V1' });

  // V1: the journal API rejects an unknown entry_type.
  const entryClass = entryFor(entry);
  if (entryClass === undefined) return refuse(response, 422, 'The entry_type is unknown.', entry, { rule: 'V1' });

  // V1 and V2: the entry is valid for the schema of its type.
  // Each issue gives the path of the field and the constraint that it breaks.
  // The path is instancePath in Ajv 8 and dataPath in Ajv 7.
  const issues = entryClass.validate().map((error) => ({
    path: error.instancePath ?? error.dataPath,
    message: error.message,
    params: error.params,
  }));
  if (issues.length > 0) return refuse(response, 422, 'The entry is not valid for its schema.', entry, { rule: 'V1', issues });

  // J1: the receiver holds the journal.
  if (!journalIds.has(entry.journal_id as string)) return refuse(response, 404, 'The journal is unknown.', entry, { rule: 'J1' });

  // E3 to E6: the store applies the rules for the lifecycle of an entry.
  const result = store.add(entry);
  if (result.stored) return send(response, 200, { code: 200, message: 'The entry is stored.', warning: [] });
  if (result.rule === null) {
    // A refusal with a reason and no rule. This receiver chose the status 422 for it, so that a client knows that the entry is not stored.
    const message = result.reason === 'other-journal' ? 'The entry_id is stored in another journal.' : 'This receiver cannot read the revision time.';
    return refuse(response, 422, message, entry, { reason: result.reason });
  }
  const [status, message] = storeRefusals[result.rule];
  refuse(response, status, message, entry, { rule: result.rule });
}

// Returns the value of limit or skip. Returns the default if the parameter is absent,
// and undefined if the value is not a whole number of 0 or more with at most nine digits.
function pageValue(url: URL, name: string, fallback: number): number | undefined {
  const text = url.searchParams.get(name);
  if (text === null) return fallback;
  return /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

// GET /journals/entries?journalId=<id>: every revision of the journal, in the order of acceptance (rule Q2).
function listEntries(url: URL, response: ServerResponse): void {
  const journalId = url.searchParams.get('journalId');
  if (journalId === null) return sendError(response, 400, 'The parameter journalId is required.');
  const limit = pageValue(url, 'limit', 10);
  const skip = pageValue(url, 'skip', 0);
  if (limit === undefined || skip === undefined) return sendError(response, 400, 'limit and skip are whole numbers from 0 to 999999999.');
  if (!journalIds.has(journalId)) return sendError(response, 404, 'The journal is unknown.');

  // E7: the list leaves out archived entries, unless the caller asks for them.
  const all = store.list(journalId, { includeArchived: url.searchParams.get('includeArchived') === 'true' });
  const items = all.slice(skip, skip + limit).map((item) => item.entry);
  send(response, 200, { items, limit, skip, total: all.length });
}

// GET /journals/entries/<entryId>: the latest revision of one entry (rule E2).
function readEntry(entryId: string, response: ServerResponse): void {
  const latest = store.latest(entryId);
  if (latest === undefined) return sendError(response, 404, 'The entry is unknown.');
  // E7: the answer for an archived entry differs from the answer for an unknown entry.
  if (store.isArchived(entryId)) return sendError(response, 410, 'The entry is archived.');
  send(response, 200, latest.entry);
}

// DELETE /journals/entries/<entryId>: E7. Archiving marks the entry. It removes nothing.
function archiveEntry(entryId: string, response: ServerResponse): void {
  const result = store.archive(entryId);
  if (result === 'unknown') return sendError(response, 404, 'The entry is unknown.');
  // E7: the journal API rejects the archiving of an archived entry.
  if (result === 'already-archived') return sendError(response, 410, 'The entry is already archived.', { rule: 'E7' });
  send(response, 200, { code: 200, message: 'The entry is archived.' });
}

// Returns the URL of a request. Returns undefined if the request target is malformed, such as //[.
function requestUrl(request: IncomingMessage): URL | undefined {
  try {
    return new URL(request.url ?? '/', `http://localhost:${port}`);
  } catch {
    return undefined;
  }
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = requestUrl(request);
  if (url === undefined) return sendError(response, 400, 'The request target is malformed.');
  const method = request.method;
  if (url.pathname === '/journals/entries' && method === 'POST') return receiveEntry(request, response);
  if (url.pathname === '/journals/entries' && method === 'GET') return listEntries(url, response);

  // The entryId is the last part of the path: /journals/entries/<entryId>.
  const entryId = /^\/journals\/entries\/([^/]+)$/.exec(url.pathname)?.[1];
  if (entryId !== undefined && method === 'GET') return readEntry(entryId, response);
  if (entryId !== undefined && method === 'DELETE') return archiveEntry(entryId, response);
  sendError(response, 404, 'This receiver has no such route.');
}

const server = createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    // An unexpected error stops this request, but not the receiver.
    console.error(error);
    if (!response.headersSent) sendError(response, 500, 'An unexpected error occurred.');
  });
});

// Listen on this computer only. Other computers on the network cannot reach the receiver.
server.listen(port, 'localhost', () => {
  console.log(`Journals: ${[...journalIds].join(', ')}`);
  console.log(`Listening on http://localhost:${port}`);
});
