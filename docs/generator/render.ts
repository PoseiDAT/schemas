import { groupId, renderTree } from './tree-html.ts';
import type { PageModel, SchemaLink } from './types.ts';

/** Keeps a cell on one line and its pipes from ending the cell. */
function escapeLine(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

/**
 * Escapes < and > outside code spans, so they cannot become markup. Text inside
 * code spans keeps its < and >, because a code span does not decode entities.
 */
function escapeAngles(text: string): string {
  return text
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/</g, '&lt;').replace(/>/g, '&gt;')))
    .join('');
}

/** Makes a text safe for one cell of a Markdown table. */
export function escapeCell(text: string): string {
  return escapeAngles(escapeLine(text));
}

/**
 * Makes a text safe for one paragraph. Line breaks become spaces, so no line
 * can start a new block. A pipe needs no escape outside a table.
 */
function escapeParagraph(text: string): string {
  return escapeAngles(text.replace(/\s*\r?\n\s*/g, ' ').trim());
}

const linkTo = (link: SchemaLink) => `[${link.title}](/reference/${link.slug}/)`;

export function renderPage(model: PageModel): string {
  const frontmatter = ['---', `title: ${JSON.stringify(model.title)}`];
  if (model.description) frontmatter.push(`description: ${JSON.stringify(model.description)}`);
  frontmatter.push('editUrl: false', '---');

  const blocks: string[] = [frontmatter.join('\n')];
  // The frontmatter description feeds only the meta tag, so the body repeats it.
  if (model.description) blocks.push(escapeParagraph(model.description));
  blocks.push(`Schema: [${model.id}](/schema/${model.slug}.json)`);
  if (model.extends.length > 0) {
    // The inherited rows are in the tree, under a label. The link goes to that label.
    const shown = new Set(model.view.groups.filter(group => group.rows.length > 0).map(group => group.from?.slug));
    const parent = (link: SchemaLink) =>
      linkTo(link) + (shown.has(link.slug) ? ` ([inherited properties](#${groupId(link.slug)}))` : '');
    blocks.push(`Extends: ${model.extends.map(parent).join(', ')}`);
  }

  if (model.kind === 'enum') {
    blocks.push(['## Codes', '', '| Code | Meaning |', '| --- | --- |',
      ...model.codes.map(c => `| \`${escapeLine(c.code)}\` | ${escapeCell(c.meaning)} |`)].join('\n'));
  } else {
    // The tree holds the own and the inherited properties, and the notes about the object.
    let tree: string;
    try {
      tree = renderTree(model.view);
    } catch (error) {
      // The tree does not know its page. The reader of the error needs the file.
      throw new Error(`${model.slug}.json: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    blocks.push(['## Properties', '', tree].join('\n'));
  }

  if (model.usedBy.length > 0) {
    blocks.push(['## Used by', '', ...model.usedBy.map(l => `- ${linkTo(l)}`)].join('\n'));
  }
  for (const example of model.examples) {
    blocks.push([`## Example: ${example.name}`, '', '```json', example.json, '```'].join('\n'));
  }
  if (model.notes !== null) blocks.push(`## Notes\n\n${model.notes}`);

  return blocks.join('\n\n') + '\n';
}

/**
 * Lists the schemas in three groups. The sidebar in astro.config.mjs has the
 * same three folders. A schema in another folder fails, because neither the
 * index nor the sidebar has a place for it.
 */
export function renderIndex(models: PageModel[]): string {
  const groups: [string, string][] = [['Entries', 'entry/'], ['Core', 'core/'], ['Enums', 'enum/']];
  for (const model of models) {
    if (!groups.some(([, prefix]) => model.slug.startsWith(prefix))) {
      const folder = model.slug.split('/')[0];
      throw new Error(`${model.slug}.json: the folder "${folder}" is not entry, core or enum. `
        + 'The reference index and the sidebar have no group for it.');
    }
  }
  const blocks = [
    ['---', 'title: "Reference"', 'description: "Look up PoseiDAT schemas, field definitions, allowed codes, and journal API rules."', 'editUrl: false', '---'].join('\n'),
    'Each schema page lists the fields or codes you can use, links to the JSON Schema, and shows which other schemas reference it.',
    [
      '- [Entries](#entries): Find the fields for a departure, a device measurement, or another entry type.',
      '- [Core](#core): Look up the journal itself and shared objects such as vessels, ports, and positions.',
      '- [Enums](#enums): Find the allowed codes for fields such as fishing gear type and GNSS fix quality.',
    ].join('\n'),
    'See [Journal API](/journal-api/) for the rules on accepting, storing, and retrieving entries.',
  ];
  for (const [heading, prefix] of groups) {
    const list = models.filter(m => m.slug.startsWith(prefix));
    if (list.length === 0) continue;
    blocks.push([`## ${heading}`, '', ...list.map(m => `- ${linkTo(m)}`)].join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
