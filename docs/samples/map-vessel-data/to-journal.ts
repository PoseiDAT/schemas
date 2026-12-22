import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Journal } from '@poseidat/schemas';
import type { ICoreJournal, ICoreVessel } from '@poseidat/schemas';

// How each field of the record becomes a property of the Vessel schema.
// A field of the record that is not in this list has no property in the schema. It is left out.
const mapping: { from: string; to: string; type: 'text' | 'number' | 'date' }[] = [
  { from: 'vesselName', to: 'name', type: 'text' },
  { from: 'flag', to: 'flag_state', type: 'text' },
  { from: 'hullNo', to: 'hull_number', type: 'text' },
  { from: 'callSign', to: 'call_sign', type: 'text' },
  { from: 'grossTonnage', to: 'gross_tonnage', type: 'number' },
  { from: 'lengthOverAll', to: 'full_length', type: 'number' },
  { from: 'registeredOn', to: 'registration_date', type: 'date' },
];

// Makes a journal from a vessel record. A property with no value is not in the journal.
export function toJournal(record: Record<string, unknown>, journalId: string): ICoreJournal {
  const vessel: Record<string, unknown> = {};
  for (const { from, to, type } of mapping) {
    const value = record[from];
    // The schema accepts no null. An empty text or a text of spaces has no value either, so this mapping leaves it out.
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) continue;
    if (type === 'number') {
      // A number in text, such as "402", becomes a number.
      // A text that is not a number stays as it is, so that the validation reports it.
      const number = typeof value === 'string' ? Number(value) : value;
      vessel[to] = typeof number === 'number' && Number.isFinite(number) ? number : value;
    } else if (type === 'date') {
      // The schema wants a date without a time: take the first ten characters of a date-time.
      vessel[to] = String(value).slice(0, 10);
    } else {
      vessel[to] = String(value);
    }
  }
  // The caller must give a record that has a value for each required property. The validation checks this.
  return { journal_id: journalId, vessel: vessel as unknown as ICoreVessel };
}

// Read vessel-record.json from the folder of this file.
// The sample uses a fixed journal identifier, so the output stays the same.
const path = join(import.meta.dirname, 'vessel-record.json');
const record = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
const data = toJournal(record, '6f1c2a52-8d3b-4a0e-9c1f-5b7e2d4a9c10');
console.log(JSON.stringify(data, null, 2));

const errors = new Journal(data).validate();
if (errors.length === 0) {
  console.log('The journal is valid.');
} else {
  for (const error of errors) {
    console.log(error.message, JSON.stringify(error.params));
  }
}
