import type { ReaderFolder } from './harness.ts';

// The files that the pages tell the reader to create.
// Each key is the path in the reader's folder, as the title of the code block on the page.
// Each value is the file in docs/ that the page imports with ?raw.
// The folder builders of the tests and the page test both use these tables.

/** The reader's folder of the five lessons, complete after lesson 5, and the files of the guides that work in the same folder. */
export const lessonFiles: Readonly<Record<string, string>> = {
  // Lesson 1
  'journal.json': 'examples/core/journal/minimal.json',
  'validate-journal.ts': 'samples/first-journal/validate-journal.ts',
  // Lesson 2
  'measurements/equipment-inventory.json': 'examples/entry/equipment-inventory/gnss-and-engine.json',
  'measurements/position.json': 'examples/entry/device-measurement/position.json',
  'measurements/temperature.json': 'examples/entry/device-measurement/temperature.json',
  'validate-measurements.ts': 'samples/record-a-measurement/validate-measurements.ts',
  // Lesson 3
  'trip/departure.json': 'examples/entry/departure/fishing-trip.json',
  'trip/fishing-activity.json': 'examples/entry/fishing-activity/fishing-trip.json',
  'trip/end-of-fishing.json': 'examples/entry/end-of-fishing/fishing-trip.json',
  'trip/arrival.json': 'examples/entry/arrival/fishing-trip.json',
  'validate-trip.ts': 'samples/record-a-fishing-trip/validate-trip.ts',
  // Lesson 4
  'trip/fishing-activity-revision-2.json': 'examples/entry/fishing-activity/fishing-trip-revision-2.json',
  'journal-view.ts': 'samples/correct-an-entry/journal-view.ts',
  'trip/departure-revision-2.json': 'samples/correct-an-entry/departure-revision-2.json',
  // Lesson 5
  'entry-classes.ts': 'samples/build-a-receiver/entry-classes.ts',
  'store.ts': 'samples/build-a-receiver/store.ts',
  'server.ts': 'samples/build-a-receiver/server.ts',
  'refused/arrival-without-port.json': 'samples/build-a-receiver/arrival-without-port.json',
  // The guide "Log a GPS position" works in the same folder.
  'validate-position.ts': 'samples/log-a-gps-position/validate-position.ts',
  // The guide "Create the equipment inventory" also does. Its second revision is not in measurements/,
  // so that the file of lesson 2 still finds one inventory there.
  'validate-inventory.ts': 'samples/create-the-equipment-inventory/validate-inventory.ts',
  'equipment-inventory-revision-2.json': 'examples/entry/equipment-inventory/gnss-and-engine-revision-2.json',
};

/** The reader's folder of the guide "Map your own vessel data to a journal". */
export const vesselGuideFiles: Readonly<Record<string, string>> = {
  'vessel-record.json': 'samples/map-vessel-data/vessel-record.json',
  'to-journal.ts': 'samples/map-vessel-data/to-journal.ts',
};

/** Copies the named files of a table into a reader folder. */
export function putReaderFiles(folder: ReaderFolder, table: Readonly<Record<string, string>>, readerPaths: string[]): void {
  for (const readerPath of readerPaths) {
    const repoPath = table[readerPath];
    if (repoPath === undefined) throw new Error(`${readerPath} is not in the table of reader files.`);
    folder.put(readerPath, repoPath);
  }
}
