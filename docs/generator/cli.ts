import { resolve } from 'node:path';
import { generate } from './generate.ts';

// The paths come from the location of this file, never from the current directory.
const docsDir = resolve(import.meta.dirname, '..');

let schemaDir = resolve(docsDir, '../src/schema');
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--schemas' && args[i + 1] !== undefined) {
    schemaDir = resolve(args[++i]);
  } else {
    console.error(`Unknown argument: ${args[i]}. Usage: node generator/cli.ts [--schemas <dir>]`);
    process.exit(1);
  }
}

try {
  const result = generate({
    schemaDir,
    notesDir: resolve(docsDir, 'schema-notes'),
    examplesDir: resolve(docsDir, 'examples'),
    outDir: resolve(docsDir, 'src/content/docs/reference'),
    publicDir: resolve(docsDir, 'public/schema'),
  });
  console.log(`Generated ${result.pages} pages. Enum codes without a meaning: ${result.codesWithoutMeaning}.`);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
