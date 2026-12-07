import type { JsonObject, Notes, PageModel, PropertyRow, SchemaFile, SchemaLink } from './types.ts';

type Examples = Map<string, { name: string; json: string }[]>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const code = (value: unknown) => '`' + JSON.stringify(value) + '`';

/** Matches a patternProperties key such as ^(a|b|c)$ and returns the names. */
function patternNames(key: string): string[] | null {
  const match = /^\^\(([^()]+)\)\$$/.exec(key);
  return match ? match[1].split('|') : null;
}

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

  /** The type string of a property or an items object. This is the only place that holds the rules. */
  const typeString = (from: SchemaFile, prop: JsonObject, where: string): string => {
    if ('$ref' in prop) {
      const ref = target(from, prop.$ref, where);
      return `[${title(ref)}](/reference/${ref.slug}/)`;
    }
    if (Array.isArray(prop.enum)) {
      if (prop.enum.length === 1) return code(prop.enum[0]);
      return 'one of ' + prop.enum.map(code).join(', ');
    }
    if (prop.type === 'array') {
      if (!isObject(prop.items)) throw new Error(`${from.relPath}: ${where} is an array without items`);
      let text = 'array of ' + typeString(from, prop.items, `${where} items`);
      if (prop.uniqueItems === true) text += ', unique';
      if (prop.minItems !== undefined) text += `, at least ${prop.minItems}`;
      return text;
    }
    if (typeof prop.type !== 'string') {
      throw new Error(`${from.relPath}: ${where} has no type, no $ref and no enum`);
    }
    let text = prop.type;
    if (prop.format !== undefined) text += `, ${prop.format}`;
    const { minLength: min, maxLength: max } = prop;
    if (min !== undefined && max !== undefined) text += `, ${min} to ${max} characters`;
    else if (min !== undefined) text += `, at least ${min} characters`;
    else if (max !== undefined) text += `, at most ${max} characters`;
    if (prop.pattern !== undefined) text += `, pattern \`${prop.pattern}\``;
    return text;
  };

  const requiredOf = (file: SchemaFile): string[] =>
    Array.isArray(file.schema.required) ? file.schema.required.map(String) : [];

  /** alsoRequired holds the names that a child schema requires of this one. */
  const rows = (file: SchemaFile, alsoRequired: string[] = []): PropertyRow[] => {
    const props = file.schema.properties;
    if (props === undefined) return [];
    if (!isObject(props)) throw new Error(`${file.relPath}: properties is not an object`);
    const required = [...requiredOf(file), ...alsoRequired];
    return Object.entries(props).map(([name, value]) => {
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
      if ('default' in value) {
        // "Default:" starts a new sentence, so the description before it ends with one.
        const text = description.trimEnd();
        const lead = text === '' ? '' : /[.!?]$/.test(text) ? text + ' ' : text + '. ';
        description = lead + `Default: ${code(value.default)}.`;
      }
      return {
        name,
        type: typeString(file, value, `property "${name}"`),
        required: required.includes(name),
        description,
      };
    });
  };

  const extendsOf = (file: SchemaFile): SchemaFile[] => {
    const allOf = file.schema.allOf;
    if (!Array.isArray(allOf)) return [];
    return allOf.map(element => target(file, (element as JsonObject).$ref, 'allOf'));
  };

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
      const known = new Set(parents.flatMap(p => rows(p).map(r => r.name)));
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

    const kind = Array.isArray(schema.enum) ? 'enum' : 'object';
    const fileNotes = notes.get(file.slug);
    let codes: PageModel['codes'] = [];
    if (kind === 'enum') {
      const meanings = fileNotes?.codes ?? {};
      const values = (schema.enum as unknown[]).map(String);
      for (const key of Object.keys(meanings)) {
        if (!values.includes(key)) throw new Error(`${file.slug}.codes.json: the code "${key}" is not a value of the enum in ${file.relPath}`);
      }
      codes = values.map(value => ({ code: value, meaning: meanings[value] ?? '' }));
    } else if (fileNotes?.codes) {
      throw new Error(`${file.slug}.codes.json: ${file.relPath} is not an enum, so it has no codes`);
    }

    const required = requiredOf(file);
    const properties = rows(file);
    // An own property replaces an inherited one of the same name, so the page shows it once.
    const own = new Set(properties.map(r => r.name));
    const inherited = parents.map(parent => ({
      from: link(parent),
      properties: rows(parent, required).filter(r => !own.has(r.name)),
    }));
    const shown = new Set([...properties, ...inherited.flatMap(i => i.properties)].map(r => r.name));

    return {
      slug: file.slug,
      title: title(file),
      description: typeof schema.description === 'string' ? schema.description : '',
      id: file.id,
      kind,
      extends: parents.map(link),
      properties,
      inherited,
      requiredWithoutProperty: required.filter(name => !shown.has(name)),
      alternatives: Array.isArray(schema.oneOf)
        ? schema.oneOf.map(element => ((element as JsonObject).required as string[]) ?? [])
        : [],
      additionalProperties: schema.additionalProperties !== false,
      codes,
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
