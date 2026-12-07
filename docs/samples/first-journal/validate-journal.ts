import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Journal } from '@poseidat/schemas';
import type { ICoreJournal } from '@poseidat/schemas';

// Read journal.json from the folder of this file.
const path = join(import.meta.dirname, 'journal.json');
const data = JSON.parse(readFileSync(path, 'utf8')) as ICoreJournal;

const journal = new Journal(data);
const errors = journal.validate();

if (errors.length === 0) {
  console.log('The journal is valid.');
} else {
  for (const error of errors) {
    console.log(error.message, JSON.stringify(error.params));
  }
}
