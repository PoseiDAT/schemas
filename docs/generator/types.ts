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
