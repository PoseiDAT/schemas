import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ArrivalEntry, DepartureEntry, EndOfFishingEntry, FishingActivityEntry } from '@poseidat/schemas';

// The entry classes, by the value of entry_type.
const entryClasses = {
  'departure': DepartureEntry,
  'fishing-activity': FishingActivityEntry,
  'end-of-fishing': EndOfFishingEntry,
  'arrival': ArrivalEntry,
};

// Read the files of the folder trip, next to this file, in name order.
// Skip each file that is not a JSON file, such as .DS_Store.
const folder = join(import.meta.dirname, 'trip');
const names = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort();

for (const name of names) {
  const data = JSON.parse(readFileSync(join(folder, name), 'utf8'));

  // Read entry_type first. The constructor of an entry class replaces it.
  const entryType: string = data.entry_type;
  if (!Object.hasOwn(entryClasses, entryType)) {
    console.log(`${name}: unknown entry type "${entryType}"`);
    continue;
  }

  const EntryClass = entryClasses[entryType as keyof typeof entryClasses];
  const errors = new EntryClass(data).validate();

  if (errors.length === 0) {
    console.log(`${name}: valid`);
  } else {
    console.log(`${name}: ${errors.length} errors`);
    for (const error of errors) {
      console.log(`  ${error.message} ${JSON.stringify(error.params)}`);
    }
  }
}
