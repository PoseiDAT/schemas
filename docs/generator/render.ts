import type { PageModel, PropertyRow, SchemaLink } from './types.ts';

/** Keeps a cell on one line and its pipes from ending the cell. */
function escapeLine(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

/**
 * Makes a text safe for one cell of a Markdown table. Text inside code spans
 * keeps its < and >, because a code span does not decode entities.
 */
export function escapeCell(text: string): string {
  return escapeLine(text)
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(/</g, '&lt;').replace(/>/g, '&gt;')))
    .join('');
}

const linkTo = (link: SchemaLink) => `[${link.title}](/reference/${link.slug}/)`;

function propertyTable(rows: PropertyRow[]): string[] {
  return [
    '| Name | Type | Required | Description |',
    '| --- | --- | --- | --- |',
    ...rows.map(r =>
      `| \`${escapeLine(r.name)}\` | ${escapeCell(r.type)} | ${r.required ? 'yes' : 'no'} | ${escapeCell(r.description)} |`),
  ];
}

export function renderPage(model: PageModel): string {
  const frontmatter = ['---', `title: ${JSON.stringify(model.title)}`];
  if (model.description) frontmatter.push(`description: ${JSON.stringify(model.description)}`);
  frontmatter.push('editUrl: false', '---');

  const blocks: string[] = [frontmatter.join('\n')];
  blocks.push(`Schema: [${model.id}](/schema/${model.slug}.json)`);
  if (model.extends.length > 0) blocks.push(`Extends: ${model.extends.map(linkTo).join(', ')}`);

  if (model.kind === 'enum') {
    blocks.push(['## Codes', '', '| Code | Meaning |', '| --- | --- |',
      ...model.codes.map(c => `| \`${escapeLine(c.code)}\` | ${escapeCell(c.meaning)} |`)].join('\n'));
  } else if (model.properties.length > 0) {
    blocks.push(['## Properties', '', ...propertyTable(model.properties)].join('\n'));
  }

  for (const inherited of model.inherited) {
    if (inherited.properties.length === 0) continue;
    blocks.push([`## Inherited from ${inherited.from.title}`, '', ...propertyTable(inherited.properties)].join('\n'));
  }

  if (model.kind === 'object') {
    if (model.alternatives.length > 0) {
      const alternatives = model.alternatives.map(names => names.map(n => `\`${n}\``).join(' and '));
      blocks.push(`Exactly one of these must be present: ${alternatives.join(', or ')}.`);
    }
    blocks.push(model.additionalProperties ? 'Additional properties are allowed.' : 'Additional properties are not allowed.');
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

export function renderIndex(models: PageModel[]): string {
  const groups: [string, string][] = [['Entries', 'entry/'], ['Core', 'core/'], ['Enums', 'enum/']];
  const blocks = [
    ['---', 'title: "Reference"', 'description: "The reference of every PoseiDAT schema."', 'editUrl: false', '---'].join('\n'),
    'Every PoseiDAT schema has a page here. Each page lists its properties, or its codes, and the schemas that use it.',
  ];
  for (const [heading, prefix] of groups) {
    const list = models.filter(m => m.slug.startsWith(prefix));
    if (list.length === 0) continue;
    blocks.push([`## ${heading}`, '', ...list.map(m => `- ${linkTo(m)}`)].join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
