import type { Code, Fact, JsonObject, Notes, ObjectView, PageModel, RowChild, SchemaFile, SchemaLink, TreeRow, TypePart } from './types.ts';

type Examples = Map<string, { name: string; json: string }[]>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A value of the data as the page shows it. A text shows as it is if the property is of the type string.
 * Every other value shows as JSON, so that the text "1" and the number 1 do not look the same.
 */
const literal = (value: unknown, isText: boolean) =>
  (isText && typeof value === 'string' && value !== '' ? value : JSON.stringify(value));

/** A referenced enum with at most this number of codes shows its codes in the row, as an inline enum does. */
const CODES_IN_ROW = 8;

const characters = (count: unknown) => (count === 1 ? '1 character' : `${String(count)} characters`);

/** Matches a patternProperties key such as ^(a|b|c)$ and returns the names. */
function patternNames(key: string): string[] | null {
  const match = /^\^\(([^()]+)\)\$$/.exec(key);
  return match ? match[1].split('|') : null;
}

const EMPTY_VIEW: ObjectView = { groups: [], alternatives: [], additionalProperties: true, requiredWithoutProperty: [] };

export function buildPageModels(files: SchemaFile[], notes: Map<string, Notes>, examples: Examples): PageModel[] {
  const byId = new Map(files.map(f => [f.id, f]));
  const bySlug = new Map(files.map(f => [f.slug, f]));

  for (const slug of notes.keys()) {
    if (!bySlug.has(slug)) {
      throw new Error(`Notes for "${slug}" (${slug}.md or ${slug}.codes.json): no schema has this slug`);
    }
  }
  for (const slug of examples.keys()) {
    if (!bySlug.has(slug)) throw new Error(`Examples in the folder "${slug}": no schema has this slug`);
  }

  const title = (file: SchemaFile) => String(file.schema.title ?? file.slug);
  const link = (file: SchemaFile): SchemaLink => ({ title: title(file), slug: file.slug });

  const target = (from: SchemaFile, ref: unknown, where: string): SchemaFile => {
    const found = typeof ref === 'string' ? byId.get(ref) : undefined;
    if (!found) throw new Error(`${from.relPath}: ${where} has a $ref to ${JSON.stringify(ref)}, and no schema has this $id`);
    return found;
  };

  const isEnum = (file: SchemaFile) => Array.isArray(file.schema.enum);

  /** The codes of an enum schema, each with its meaning from the notes. */
  const codesOf = (file: SchemaFile): Code[] => {
    const meanings = notes.get(file.slug)?.codes ?? {};
    const values = (file.schema.enum as unknown[]).map(String);
    for (const key of Object.keys(meanings)) {
      if (!values.includes(key)) throw new Error(`${file.slug}.codes.json: the code "${key}" is not a value of the enum in ${file.relPath}`);
    }
    return values.map(value => ({ code: value, meaning: meanings[value] ?? '' }));
  };

  /**
   * The type label of a property or an items object, and what opens under its row.
   * `rows` then moves a short code list from under the row into the row.
   * `stack` holds the $id of each schema that is open above this property,
   * so that a schema never opens inside itself.
   */
  const typeOf = (from: SchemaFile, prop: JsonObject, where: string, stack: string[]): { type: TypePart[]; child: RowChild | null } => {
    if ('$ref' in prop) {
      const ref = target(from, prop.$ref, where);
      const part: TypePart = { text: title(ref), slug: ref.slug };
      if (isEnum(ref)) {
        const base = typeof ref.schema.type === 'string' ? ref.schema.type : 'string';
        return { type: [{ text: `${base} · ` }, part], child: { kind: 'codes', link: link(ref), codes: codesOf(ref), listed: false } };
      }
      if (stack.includes(ref.id)) return { type: [part], child: null };
      return { type: [part], child: { kind: 'object', link: link(ref), view: viewOf(ref, [...stack, ref.id]) } };
    }
    if (prop.type === 'array') {
      if (!isObject(prop.items)) throw new Error(`${from.relPath}: ${where} is an array without items`);
      const items = typeOf(from, prop.items, `${where} items`, stack);
      return { type: [{ text: 'array of ' }, ...items.type], child: items.child };
    }
    if (typeof prop.type !== 'string') {
      if (Array.isArray(prop.enum)) return { type: [{ text: 'enum' }], child: null };
      throw new Error(`${from.relPath}: ${where} has no type, no $ref and no enum`);
    }
    const format = prop.format !== undefined ? `<${String(prop.format)}>` : '';
    return { type: [{ text: prop.type + format }], child: null };
  };

  const allowedLabel = (count: number) => (count === 1 ? 'Allowed value' : 'Allowed values');

  /**
   * The details of a property that its type label does not hold.
   * `isText` is true if the values of the property are of the type string.
   */
  const factsOf = (prop: JsonObject, isText: boolean): Fact[] => {
    const facts: Fact[] = [];
    if (Array.isArray(prop.enum)) {
      facts.push({ label: allowedLabel(prop.enum.length), values: prop.enum.map(value => literal(value, isText)), code: true });
    }
    if ('default' in prop) facts.push({ label: 'Default', values: [literal(prop.default, isText)], code: true });
    const { minLength: min, maxLength: max } = prop;
    if (min !== undefined && min === max) facts.push({ label: 'Length', values: [`exactly ${characters(min)}`], code: false });
    else if (min !== undefined && max !== undefined) facts.push({ label: 'Length', values: [`${String(min)} to ${characters(max)}`], code: false });
    else if (min !== undefined) facts.push({ label: 'Length', values: [`at least ${characters(min)}`], code: false });
    else if (max !== undefined) facts.push({ label: 'Length', values: [`at most ${characters(max)}`], code: false });
    if (prop.pattern !== undefined) facts.push({ label: 'Pattern', values: [String(prop.pattern)], code: true });
    const items: string[] = [];
    if (prop.uniqueItems === true) items.push('unique');
    if (prop.minItems !== undefined) items.push(`at least ${prop.minItems}`);
    if (items.length > 0) facts.push({ label: 'Items', values: items, code: false });
    return facts;
  };

  const requiredOf = (file: SchemaFile): string[] =>
    Array.isArray(file.schema.required) ? file.schema.required.map(String) : [];

  /** `required` holds every name that is required of this schema, also by a schema that extends it. */
  const rows = (file: SchemaFile, required: string[], stack: string[]): TreeRow[] => {
    const props = file.schema.properties;
    if (props === undefined) return [];
    if (!isObject(props)) throw new Error(`${file.relPath}: properties is not an object`);
    return Object.entries(props).map(([name, value]): TreeRow => {
      if (!isObject(value)) throw new Error(`${file.relPath}: property "${name}" is not an object`);
      if ('properties' in value) {
        throw new Error(`${file.relPath}: property "${name}" has its own properties (an inline object), which the generator does not support`);
      }
      // The property description, else the property title, else the description of the $ref target.
      let description = typeof value.description === 'string' ? value.description : '';
      if (!description && typeof value.title === 'string') description = value.title;
      if (!description && '$ref' in value) {
        const ref = target(file, value.$ref, `property "${name}"`);
        if (typeof ref.schema.description === 'string') description = ref.schema.description;
      }
      const { type, child: found } = typeOf(file, value, `property "${name}"`, stack);
      // A property with a $ref has the type of the schema that it refers to.
      const valueType = '$ref' in value ? target(file, value.$ref, `property "${name}"`).schema.type : value.type;
      const facts = factsOf(value, valueType === 'string');
      let child = found;
      // A short code list shows in the row. The row then opens only if a code has a meaning to show.
      if (child?.kind === 'codes' && child.codes.length <= CODES_IN_ROW) {
        facts.unshift({ label: allowedLabel(child.codes.length), values: child.codes.map(item => item.code), code: true });
        child = child.codes.some(item => item.meaning !== '') ? { ...child, listed: true } : null;
      }
      return { name, type, required: required.includes(name), choice: false, description, facts, child };
    });
  };

  const extendsOf = (file: SchemaFile): SchemaFile[] => {
    const allOf = file.schema.allOf;
    if (!Array.isArray(allOf)) return [];
    return allOf.map(element => target(file, (element as JsonObject).$ref, 'allOf'));
  };

  /** The names that each element of oneOf requires. Only the form that the page can describe passes. */
  const oneOfSets = (file: SchemaFile): string[][] => {
    const oneOf = file.schema.oneOf;
    if (oneOf === undefined) return [];
    if (!Array.isArray(oneOf) || oneOf.length < 2) throw new Error(`${file.relPath}: oneOf is not a list of at least two elements`);
    return oneOf.map((element: unknown, index) => {
      const names: unknown = isObject(element) ? element.required : undefined;
      if (!Array.isArray(names) || names.length === 0 || !names.every(name => typeof name === 'string')) {
        throw new Error(`${file.relPath}: element ${index + 1} of oneOf has no required list of names`);
      }
      return [...new Set(names as string[])];
    });
  };

  /** function, not const: typeOf and viewOf call each other. */
  function viewOf(file: SchemaFile, stack: string[]): ObjectView {
    const schema = file.schema;
    const parents = extendsOf(file);

    // The page shows the properties and the required names of an extended schema, and no more than that.
    for (const parent of parents) {
      for (const keyword of ['allOf', 'oneOf']) {
        if (keyword in parent.schema) {
          throw new Error(`${file.relPath}: the extended schema ${parent.relPath} has its own ${keyword}, which the generator does not show`);
        }
      }
    }

    // A name that every element of oneOf requires is required. The other names are the choice.
    const sets = oneOfSets(file);
    const common = sets.length > 0 ? sets[0].filter(name => sets.every(set => set.includes(name))) : [];
    const alternatives = sets.map(set => set.filter(name => !common.includes(name)));
    // Without a name of its own, an element means "the other names must be absent". The page has no sentence for that.
    if (alternatives.some(set => set.length === 0)) {
      throw new Error(`${file.relPath}: an element of oneOf requires only names that every element requires, and the generator cannot describe that rule`);
    }
    const choice = new Set(alternatives.flat());

    const required = [...new Set([...requiredOf(file), ...common])];
    const own = rows(file, required, stack);
    // An own property replaces an inherited one of the same name, so the page shows it once.
    const ownNames = new Set(own.map(row => row.name));
    const groups: ObjectView['groups'] = [{ from: null, rows: own }];
    const inheritedFrom = new Map<string, SchemaFile>();
    for (const parent of parents) {
      const inherited = rows(parent, [...requiredOf(parent), ...required], stack).filter(row => !ownNames.has(row.name));
      for (const row of inherited) {
        const earlier = inheritedFrom.get(row.name);
        if (earlier !== undefined) {
          throw new Error(`${file.relPath}: the extended schemas ${earlier.relPath} and ${parent.relPath} both have the property "${row.name}", which the generator does not show`);
        }
        inheritedFrom.set(row.name, parent);
      }
      groups.push({ from: link(parent), rows: inherited });
    }
    const shown = new Set<string>();
    for (const group of groups) {
      for (const row of group.rows) {
        shown.add(row.name);
        if (choice.has(row.name)) row.choice = true;
      }
    }

    // A name of the choice gets its mark on a row. Without a row, the page cannot show it.
    for (const name of choice) {
      if (!shown.has(name)) {
        throw new Error(`${file.relPath}: oneOf names "${name}", which is not a property of the schema or of a schema that it extends`);
      }
    }

    return {
      groups,
      alternatives,
      additionalProperties: schema.additionalProperties !== false,
      requiredWithoutProperty: required.filter(name => !shown.has(name)),
    };
  }

  const usedBy = new Map<string, Set<string>>();
  for (const file of files) {
    const refs: unknown[] = [];
    if (isObject(file.schema.properties)) {
      for (const prop of Object.values(file.schema.properties)) {
        if (!isObject(prop)) continue;
        refs.push(prop.$ref);
        if (isObject(prop.items)) refs.push(prop.items.$ref);
      }
    }
    for (const parent of extendsOf(file)) refs.push(parent.id);
    for (const ref of refs) {
      if (ref === undefined) continue;
      const used = target(file, ref, 'a reference');
      const users = usedBy.get(used.slug) ?? new Set<string>();
      users.add(file.slug);
      usedBy.set(used.slug, users);
    }
  }

  return files.map((file): PageModel => {
    const schema = file.schema;
    const parents = extendsOf(file);

    if (isObject(schema.patternProperties)) {
      const known = new Set(parents.flatMap(p => (isObject(p.schema.properties) ? Object.keys(p.schema.properties) : [])));
      for (const key of Object.keys(schema.patternProperties)) {
        const names = patternNames(key);
        if (!names) throw new Error(`${file.relPath}: patternProperties key ${JSON.stringify(key)} does not have the form ^(name1|name2)$`);
        for (const name of names) {
          if (!known.has(name)) {
            throw new Error(`${file.relPath}: patternProperties key ${JSON.stringify(key)} names "${name}", which no extended schema has as a property`);
          }
        }
      }
    }

    const kind = isEnum(file) ? 'enum' : 'object';
    const fileNotes = notes.get(file.slug);
    if (kind === 'object' && fileNotes?.codes) {
      throw new Error(`${file.slug}.codes.json: ${file.relPath} is not an enum, so it has no codes`);
    }

    return {
      slug: file.slug,
      title: title(file),
      description: typeof schema.description === 'string' ? schema.description : '',
      id: file.id,
      kind,
      extends: parents.map(link),
      view: kind === 'object' ? viewOf(file, [file.id]) : EMPTY_VIEW,
      codes: kind === 'enum' ? codesOf(file) : [],
      usedBy: [...(usedBy.get(file.slug) ?? [])].sort().map(slug => {
        const user = bySlug.get(slug);
        if (user === undefined) throw new Error(`model.ts: the schema "${slug}" is used by "${file.slug}" but is absent from the schema list`);
        return link(user);
      }),
      examples: examples.get(file.slug) ?? [],
      notes: fileNotes?.markdown ?? null,
    };
  });
}
