import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { ICoreJournal } from '@poseidat/schemas';
import { entryFor } from './entry-classes.ts';
import type { ValidationError } from './entry-classes.ts';
import { EntryStore } from './store.ts';

// This receiver knows one journal: journal.json, next to this file.
const journal = JSON.parse(readFileSync(join(import.meta.dirname, 'journal.json'), 'utf8')) as ICoreJournal;
const journalIds = new Set([journal.journal_id]);

const store = new EntryStore();
const port = Number(process.env.PORT ?? 3000);

// Sends data as JSON with an indent of two spaces, so that a person can read it.
function send(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data, null, 2) + '\n');
}

// Reads the complete body of a request as text.
async function readBody(request: IncomingMessage): Promise<string> {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) body += chunk;
  return body;
}

// Returns the body as an object. Returns undefined if the body is not a JSON object.
function parseObject(body: string): Record<string, unknown> | undefined {
  try {
    const data: unknown = JSON.parse(body);
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    // The body is not JSON.
  }
  return undefined;
}

// Answers with a refusal. The store keeps the refused entry with the reason and the errors.
function refuse(response: ServerResponse, status: number, entry: unknown, reason: string, errors: ValidationError[] = []): void {
  store.reject(entry, reason, errors);
  send(response, status, errors.length > 0 ? { accepted: false, reason, errors } : { accepted: false, reason });
}

// POST /entries: the rules of this receiver, in this order.
async function receiveEntry(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const body = await readBody(request);

  // Rule 1: the body is a JSON object.
  const entry = parseObject(body);
  if (entry === undefined) return refuse(response, 400, body, 'not-a-json-object');

  // Rule 2: this receiver knows the journal.
  if (typeof entry.journal_id !== 'string' || !journalIds.has(entry.journal_id)) {
    return refuse(response, 422, entry, 'unknown-journal');
  }

  // Rule 3: entry_type is one of the ten entry types.
  const entryClass = entryFor(entry);
  if (entryClass === undefined) return refuse(response, 422, entry, 'unknown-entry-type');

  // Rule 4: the entry is valid for the schema of its type. Each error keeps only message and params.
  const errors = entryClass.validate().map(({ message, params }) => ({ message, params }));
  if (errors.length > 0) return refuse(response, 422, entry, 'invalid-entry', errors);

  // Rules 5 and 6: the store refuses a revision of an immutable entry,
  // and a revision with the same entry_id and the same revision time as a stored one.
  // The store also refuses a revision time that it cannot read.
  const result = store.add(entry);
  if (!result.stored) return refuse(response, 409, entry, result.reason);

  send(response, 201, { accepted: true, entry_type: entry.entry_type, entry_id: entry.entry_id, revision: entry.revision });
}

// GET /entries?journal_id=<id>: the latest revision of each entry of the journal.
function listEntries(url: URL, response: ServerResponse): void {
  const journalId = url.searchParams.get('journal_id') ?? '';
  if (!journalIds.has(journalId)) return send(response, 404, { reason: 'unknown-journal' });

  const entries = store.latest(journalId).map((item) => item.entry);
  send(response, 200, { journal_id: journalId, entries });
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
  if (url === undefined) return send(response, 400, { reason: 'malformed-request-target' });
  if (url.pathname === '/entries' && request.method === 'POST') return receiveEntry(request, response);
  if (url.pathname === '/entries' && request.method === 'GET') return listEntries(url, response);
  send(response, 404, { reason: 'unknown-route' });
}

const server = createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    // An unexpected error stops this request, but not the receiver.
    console.error(error);
    if (!response.headersSent) send(response, 500, { reason: 'server-error' });
  });
});

// Listen on this computer only. Other computers on the network cannot reach the receiver.
server.listen(port, 'localhost', () => {
  console.log(`Listening on http://localhost:${port}`);
});
