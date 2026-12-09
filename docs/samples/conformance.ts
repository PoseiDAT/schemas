import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ConformanceSample {
  file: string;
  schema: 'valid' | 'invalid';
  outcome: 'accepted' | 'rejected';
  rule?: string;
  after?: string;
}

export interface ConformanceManifest {
  description: string;
  journals: string[];
  samples: ConformanceSample[];
}

/** The absolute path of the served folder docs/public/conformance. */
export const conformanceDir: string = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'conformance');

export function readManifest(): ConformanceManifest {
  return JSON.parse(readFileSync(join(conformanceDir, 'manifest.json'), 'utf8')) as ConformanceManifest;
}

/** Reads one sample. The file is as in the manifest, for example trip/03-departure.json. */
export function readSample(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(conformanceDir, file), 'utf8')) as Record<string, unknown>;
}
