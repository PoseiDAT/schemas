import {
  ArrivalEntry,
  DepartureEntry,
  DeviceMeasurementEntry,
  EndOfFishingEntry,
  EquipmentInventoryEntry,
  FishingActivityEntry,
  RouteEntry,
  VesselRegistrationEntry,
  ZoneEnterEntry,
  ZoneExitEntry,
} from '@poseidat/schemas';

// One error of validate(). This receiver uses the path, message and params.
// The path of the field is instancePath in Ajv 8, and dataPath in Ajv 7.
export interface ValidationError {
  instancePath?: string;
  dataPath?: string;
  message?: string;
  params: Record<string, unknown>;
}

// The entry classes, by the value of entry_type.
const entryClasses = {
  'arrival': ArrivalEntry,
  'departure': DepartureEntry,
  'device-measurement': DeviceMeasurementEntry,
  'end-of-fishing': EndOfFishingEntry,
  'equipment-inventory': EquipmentInventoryEntry,
  'fishing-activity': FishingActivityEntry,
  'route': RouteEntry,
  'vessel-registration': VesselRegistrationEntry,
  'zone-enter': ZoneEnterEntry,
  'zone-exit': ZoneExitEntry,
};

// Returns the entry class for the entry_type of the document, with the document in it.
// Returns undefined for an unknown entry_type.
// It reads entry_type before it creates the class, because the constructor replaces it.
export function entryFor(document: Record<string, unknown>): { validate(): ValidationError[] } | undefined {
  const entryType = document.entry_type;
  if (typeof entryType !== 'string' || !Object.hasOwn(entryClasses, entryType)) return undefined;
  const EntryClass = entryClasses[entryType as keyof typeof entryClasses];

  // Each class expects the data type of its own entry type. Together, the ten classes accept
  // no single data type, so TypeScript sees the type never here. This data is not validated yet,
  // so "as never" tells TypeScript to accept it. validate() finds each problem in it.
  return new EntryClass(document as never);
}
