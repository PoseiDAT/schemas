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

export interface PropertyRow {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface PageModel {
  slug: string;
  title: string;
  description: string;
  id: string;
  kind: 'object' | 'enum';
  extends: SchemaLink[];
  properties: PropertyRow[];
  inherited: { from: SchemaLink; properties: PropertyRow[] }[];
  /** Names in `required` that are neither an own nor an inherited property. */
  requiredWithoutProperty: string[];
  /** From oneOf: each element is a list of required property names. */
  alternatives: string[][];
  /** Absent in the schema means true. */
  additionalProperties: boolean;
  /** The meaning is '' if there is none. */
  codes: { code: string; meaning: string }[];
  /** Sorted by slug. */
  usedBy: SchemaLink[];
  examples: { name: string; json: string }[];
  notes: string | null;
}

export interface Notes {
  markdown: string | null;
  codes: Record<string, string> | null;
}
