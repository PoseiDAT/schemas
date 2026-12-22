export type JsonObject = Record<string, unknown>;

export interface SchemaFile {
  /** The path without extension, for example 'entry/departure'. */
  slug: string;
  /** The path relative to the schema folder, for example 'entry/departure.json'. */
  relPath: string;
  /** The value of $id. */
  id: string;
  schema: JsonObject;
}

export interface SchemaLink {
  title: string;
  slug: string;
}

/** One part of a type label. A part with a slug is a link to the reference page of that schema. */
export interface TypePart {
  text: string;
  slug?: string;
}

/**
 * A detail of a property that is not its type, for example its default or its pattern.
 * `code` is true if the values are literal values of the data and false if they are plain words.
 */
export interface Fact {
  label: string;
  values: string[];
  code: boolean;
}

export interface Code {
  code: string;
  /** The meaning is '' if there is none. */
  meaning: string;
}

/**
 * What opens under a row: the properties of a referenced object schema, or the codes of a referenced enum.
 * `listed` is true if the row itself already shows the codes as allowed values. The open part then adds the meanings.
 */
export type RowChild =
  | { kind: 'object'; link: SchemaLink; view: ObjectView }
  | { kind: 'codes'; link: SchemaLink; codes: Code[]; listed: boolean };

export interface TreeRow {
  name: string;
  type: TypePart[];
  required: boolean;
  /** True for a name of which exactly one of a group must be present (from oneOf). */
  choice: boolean;
  description: string;
  facts: Fact[];
  child: RowChild | null;
}

/** The properties of one object schema, with the properties that it inherits. */
export interface ObjectView {
  /** The own rows have `from: null`. Each extended schema gives one more group. */
  groups: { from: SchemaLink | null; rows: TreeRow[] }[];
  /**
   * From oneOf: exactly one of these sets of names must be present.
   * A name that every element of oneOf requires is not in a set. Its row is marked as required.
   */
  alternatives: string[][];
  /** Absent in the schema means true. */
  additionalProperties: boolean;
  /** Names in `required` or in every oneOf element that are neither an own nor an inherited property. */
  requiredWithoutProperty: string[];
}

export interface PageModel {
  slug: string;
  title: string;
  description: string;
  id: string;
  kind: 'object' | 'enum';
  extends: SchemaLink[];
  /** The tree of properties. An enum page has an empty view. */
  view: ObjectView;
  codes: Code[];
  /** Sorted by slug. */
  usedBy: SchemaLink[];
  examples: { name: string; json: string }[];
  notes: string | null;
}

export interface Notes {
  markdown: string | null;
  codes: Record<string, string> | null;
}
