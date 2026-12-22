import { v4 } from 'uuid';
import { DeviceMeasurementEntry } from '../src/index';
import { IEntryDeviceMeasurement, IMeasurementScale } from '../src/schema-types';

const validateScale = (scale: Record<string, unknown>) => new DeviceMeasurementEntry({
  journal_id: v4(),
  entry_id: v4(),
  entry_type: 'device-measurement',
  entry_datetime: '2025-04-15T00:00:00Z',
  revision: '2025-04-15T00:00:00Z',
  immutable: false,
  device_id: v4(),
  value: {
    type: 'SCALE',
    scale: { category: 'FISH', product: 'COD', weight: 1000, ...scale } as unknown as IMeasurementScale,
  },
}).validate();

describe('DeviceMeasurementEntry (SCALE)', () => {

  test('Validating a DeviceMeasurementEntry of type SCALE should succeed', () => {

    const scaleData: IMeasurementScale = {
      tow_entry_id: v4(),
      category: 'FISH',
      product: 'COD',
      product_description: 'Unsorted cod bits',
      processed: {
        fish_presentation: 'WHL',
        fish_state: 'FRO',
        package_type: 'CT',
        number_of_packages: 4,
        average_package_weight: 250,
        package_labels: ['LABEL1', 'LABEL2'],
        fish_freshness: 'A',
        conversion_factor: 1.0,
      },
      weight: 1000,
    }

    const data: IEntryDeviceMeasurement =
      {
        journal_id: v4(),
        entry_id: v4(),
        entry_type: "device-measurement",
        entry_datetime: "2025-04-15T00:00:00Z",
        revision: "2025-04-15T00:00:00Z",
        immutable: false,
        device_id: "DEVICE_ID_STRING",
        value : {
            type: "SCALE",
            scale: scaleData,
        }
    };

    const entry = new DeviceMeasurementEntry(data);

    const validationErrors = entry.validate();
    expect(validationErrors).toBeDefined();
    expect(validationErrors.length).toEqual(0);
  });

  test.each([
    ['no haul details', {}],
    ['only haul fields', { haul_number: 1, haul_date_start: '2025-04-15T13:00:00Z', haul_date_end: '2025-04-15T15:00:00Z' }],
    ['only a tow entry', { tow_entry_id: v4() }],
    ['haul fields and a tow entry', { haul_number: 1, tow_entry_id: v4() }],
  ])('Validating a scale measurement with %s should succeed', (_description, scale) => {
    expect(validateScale(scale)).toEqual([]);
  });

  test('Validating a scale measurement with a tow_entry_id that is not a UUID should fail', () => {
    const validationErrors = validateScale({ tow_entry_id: 'tow-1' });
    expect(validationErrors.map((error) => error.keyword)).toContain('format');
  });

});
