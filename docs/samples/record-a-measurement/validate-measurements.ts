import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DeviceMeasurementEntry, EquipmentInventoryEntry } from '@poseidat/schemas';

// The entry classes, by the value of entry_type.
const entryClasses = {
  'equipment-inventory': EquipmentInventoryEntry,
  'device-measurement': DeviceMeasurementEntry,
};

// Read the files of the folder measurements, next to this file, in name order.
// Skip each file that is not a JSON file, such as .DS_Store.
const folder = join(import.meta.dirname, 'measurements');
const names = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort();

// The devices of the valid equipment inventory, and the valid measurements.
// This file expects one inventory file in the folder.
// With more than one valid inventory, it keeps the devices of the last one in name order.
let deviceIds: Set<string> | undefined;
const measurements = [];

for (const name of names) {
  // A typing mistake in one file does not stop the other files.
  let data;
  try {
    data = JSON.parse(readFileSync(join(folder, name), 'utf8'));
  } catch {
    console.log(`${name}: not valid JSON`);
    continue;
  }

  // Read entry_type first. The constructor of an entry class replaces it.
  const entryType: string = data.entry_type;
  if (!Object.hasOwn(entryClasses, entryType)) {
    console.log(`${name}: unknown entry type "${entryType}"`);
    continue;
  }

  const EntryClass = entryClasses[entryType as keyof typeof entryClasses];
  const errors = new EntryClass(data).validate();

  if (errors.length > 0) {
    console.log(`${name}: ${errors.length} errors`);
    for (const error of errors) {
      console.log(`  ${error.message} ${JSON.stringify(error.params)}`);
    }
    continue;
  }
  console.log(`${name}: valid`);

  if (entryType === 'equipment-inventory') {
    deviceIds = new Set<string>();
    for (const equipment of data.equipment) {
      for (const device of equipment.devices) deviceIds.add(device.device_id);
    }
  } else {
    measurements.push({ name, data });
  }
}

// Check each valid measurement.
if (deviceIds === undefined) {
  console.log('No valid equipment inventory in the folder measurements. The file cannot check device_id.');
}
for (const { name, data } of measurements) {
  // Rule E5: a measurement is immutable, except for a measurement of type SCALE.
  if (data.immutable !== true && data.value.type !== 'SCALE') {
    console.log(`${name}: a device measurement must have immutable set to true (rule E5)`);
  }

  // Convention: device_id names a device of the equipment inventory.
  // Each measurement then stays traceable to its hardware.
  if (deviceIds !== undefined && !deviceIds.has(data.device_id)) {
    console.log(`${name}: device_id "${data.device_id}" is not a device of the equipment inventory`);
  }
}
