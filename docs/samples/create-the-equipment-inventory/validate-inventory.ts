import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EquipmentInventoryEntry } from '@poseidat/schemas';
import type { IEntryEquipmentInventory } from '@poseidat/schemas';

// Read the inventory. The first argument is the path of the file.
// Without an argument, this file reads the inventory in the folder measurements, next to this file.
const path = process.argv[2] ?? join(import.meta.dirname, 'measurements', 'equipment-inventory.json');
const data = JSON.parse(readFileSync(path, 'utf8')) as IEntryEquipmentInventory;

// Validate the entry against the schema of an equipment inventory.
const errors = new EquipmentInventoryEntry(data).validate();

if (errors.length > 0) {
  for (const error of errors) {
    console.log(error.message, error.params);
  }
} else {
  console.log('The inventory is valid.');

  // Schema validation does not compare the identifiers of an inventory.
  // Count each equipment_id and each device_id, and report an identifier that occurs more than one time.
  const counts = new Map<string, number>();
  for (const equipment of data.equipment) {
    counts.set(equipment.equipment_id, (counts.get(equipment.equipment_id) ?? 0) + 1);
    for (const device of equipment.devices) {
      counts.set(device.device_id, (counts.get(device.device_id) ?? 0) + 1);
    }
  }
  for (const [id, count] of counts) {
    if (count > 1) console.log(`The identifier ${id} occurs ${count} times.`);
  }

  // Print each device with its device_id. A measurement names its device with this value.
  for (const equipment of data.equipment) {
    console.log(`${equipment.name} (${equipment.type})`);
    for (const device of equipment.devices) {
      console.log(`  ${device.device_id}  ${device.name} (${device.type})`);
    }
  }
}
