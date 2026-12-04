import { JSONSchema7 } from 'json-schema';
import { validateSchema } from '../src/index';
import { schemas } from '../src/schemas';

// Entry schemas do not allow unknown properties.
// JSON schema draft-07 only looks at the properties of the entry schema itself,
// so each entry must also name the properties it inherits from the base entry.
//
const baseProperties = Object.keys(schemas.core.baseEntry.properties || {});

describe.each(Object.entries(schemas.entry))('Entry schema %s', (_name, schema: JSONSchema7) => {

  const additionalPropertyErrors = (object: Record<string, unknown>) =>
    validateSchema({ object, schema })
      .filter(error => error.keyword === 'additionalProperties')
      .map(error => error.params.additionalProperty);

  test('does not allow additional properties', () => {
    expect(schema.additionalProperties).toEqual(false);
    expect(additionalPropertyErrors({ unknown_property: true })).toEqual(['unknown_property']);
  });

  test('allows every base entry property', () => {
    const object = Object.fromEntries(baseProperties.map(property => [property, null]));
    expect(additionalPropertyErrors(object)).toEqual([]);
  });

  test('names each inherited property one time only', () => {
    const patterns = Object.keys(schema.patternProperties || {}).map(pattern => new RegExp(pattern));

    for (const property of baseProperties) {
      const declared = Object.keys(schema.properties || {}).includes(property) ? 1 : 0;
      const matched = patterns.filter(pattern => pattern.test(property)).length;
      expect([property, declared + matched]).toEqual([property, 1]);
    }
  });
});
