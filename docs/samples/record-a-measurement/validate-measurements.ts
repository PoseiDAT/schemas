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
const files = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({ name, data: JSON.parse(readFileSync(join(folder, name), 'utf8')) }));

// Collect the device_id of each device in the equipment inventory.
// Rule E6: a journal holds at most one equipment inventory entry.
const deviceIds = new Set<string>();
for (const { data } of files) {
  if (data.entry_type !== 'equipment-inventory') continue;
  for (const equipment of data.equipment ?? []) {
    for (const device of equipment.devices ?? []) deviceIds.add(device.device_id);
  }
}

for (const { name, data } of files) {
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
  if (entryType !== 'device-measurement') continue;

  // Rule E5: a measurement is always immutable. A journal API rejects one with immutable false.
  if (data.immutable !== true) {
    console.log(`${name}: a device measurement must have immutable set to true (rule E5)`);
  }

  // Convention: device_id names a device of the equipment inventory.
  // Each measurement then stays traceable to its hardware.
  if (!deviceIds.has(data.device_id)) {
    console.log(`${name}: device_id "${data.device_id}" is not a device of the equipment inventory`);
  }
}
