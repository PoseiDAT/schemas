import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DeviceMeasurementEntry } from '@poseidat/schemas';
import type { IEntryDeviceMeasurement } from '@poseidat/schemas';

// Read the position from the folder measurements, next to this file.
const path = join(import.meta.dirname, 'measurements', 'position.json');
const data = JSON.parse(readFileSync(path, 'utf8')) as IEntryDeviceMeasurement;

// Validate the entry against the schema of a device measurement.
const errors = new DeviceMeasurementEntry(data).validate();

if (errors.length > 0) {
  for (const error of errors) {
    console.log(error.message, error.params);
  }
} else {
  console.log('The measurement is valid.');
}
