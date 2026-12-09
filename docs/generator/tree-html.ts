import type { Fact, ObjectView, RowChild, TreeRow, TypePart } from './types.ts';

/**
 * Renders the tree of properties as one block of HTML for a Markdown page.
 *
 * Markdown ends an HTML block at the first blank line, and it reads an indented
 * line as code. So every line of the block starts with a tag, and no line is blank.
 * Each text goes through `text`, which also puts it on one line.
 */

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** One line of escaped text. */
const text = (value: string) => escapeHtml(value.replace(/\s+/g, ' ').trim());

const code = (value: string) => `<code>${text(value)}</code>`;

const pageOf = (slug: string) => `/reference/${slug}/`;

/** The id of a row. The path of names makes it unique on a page. */
export function rowId(path: string[]): string {
  return 'p-' + path.join('.');
}

function partHtml(part: TypePart): string {
  const escaped = escapeHtml(part.text.replace(/\s+/g, ' '));
  return part.slug === undefined ? escaped : `<a href="${escapeHtml(pageOf(part.slug))}">${escaped.trim()}</a>`;
}

function factHtml(fact: Fact): string {
  const values = fact.code ? fact.values.map(code).join(' ') : text(fact.values.join(', '));
  return `<span class="st-fact"><span class="st-fact-label">${text(fact.label)}</span> <span class="st-fact-values">${values}</span></span>`;
}

function flagHtml(row: TreeRow): string {
  if (row.required) return '<span class="st-flag st-required">required</span>';
  if (row.choice) return '<span class="st-flag st-choice">one of</span>';
  return '';
}

/** The lines that describe a row: its head, its description and its facts. `tag` is `div` or, inside a summary, `span`. */
function headLines(row: TreeRow, id: string, tag: 'div' | 'span'): string[] {
  const type = `<span class="st-type">${row.type.map(partHtml).join('').trim()}</span>`;
  const anchor = `<a class="st-anchor" href="#${escapeHtml(id)}" aria-label="Link to the property ${text(row.name)}">#</a>`;
  const lines = [
    `<${tag} class="st-head"><code class="st-name">${text(row.name)}</code> ${type} ${anchor}${flagHtml(row)}</${tag}>`,
  ];
  if (row.description.trim() !== '') lines.push(`<${tag} class="st-desc">${text(row.description)}</${tag}>`);
  if (row.facts.length > 0) lines.push(`<${tag} class="st-facts">${row.facts.map(factHtml).join('')}</${tag}>`);
  return lines;
}

/**
 * What is under an open row. The search of the site (Pagefind) does not index it,
 * so a search for a property finds the page of the schema that defines the property,
 * and not every page that shows the property in a nested row.
 */
const CHILDREN_OPEN = '<div class="st-children" data-pagefind-ignore>';

function childLines(child: RowChild, path: string[]): string[] {
  if (child.kind === 'object') return [CHILDREN_OPEN, ...viewLines(child.view, path), '</div>'];
  const withMeaning = child.codes.some(item => item.meaning !== '');
  if (!withMeaning) {
    return [CHILDREN_OPEN, `<p class="st-chips">${child.codes.map(item => code(item.code)).join(' ')}</p>`, '</div>'];
  }
  return [
    CHILDREN_OPEN,
    '<dl class="st-codes">',
    ...child.codes.map(item => `<div><dt>${code(item.code)}</dt><dd>${text(item.meaning)}</dd></div>`),
    '</dl>',
    '</div>',
  ];
}

function rowLines(row: TreeRow, parent: string[]): string[] {
  const path = [...parent, row.name];
  const id = escapeHtml(rowId(path));
  if (row.child === null) {
    return [`<li class="st-row" id="${id}">`, ...headLines(row, rowId(path), 'div'), '</li>'];
  }
  return [
    `<li class="st-row st-branch" id="${id}">`,
    '<details>',
    '<summary>',
    ...headLines(row, rowId(path), 'span'),
    '</summary>',
    ...childLines(row.child, path),
    '</details>',
    '</li>',
  ];
}

const names = (list: string[]) => list.map(code);

/** "a", "a or b", "a, b, or c". */
function orList(items: string[]): string {
  if (items.length <= 2) return items.join(' or ');
  return items.slice(0, -1).join(', ') + ', or ' + items[items.length - 1];
}

function viewLines(view: ObjectView, path: string[]): string[] {
  const lines: string[] = [];
  if (view.alternatives.length > 0) {
    const sets = view.alternatives.map(set => names(set).join(' and '));
    // A set with "and" needs the comma before each "or", so that the reader sees where a set ends.
    const single = view.alternatives.every(set => set.length === 1);
    lines.push(`<p class="st-note">Exactly one of these must be present: ${single ? orList(sets) : sets.join(', or ')}.</p>`);
  }
  const hasRows = view.groups.some(group => group.rows.length > 0);
  if (hasRows) {
    lines.push('<ul class="st-rows">');
    for (const group of view.groups) {
      if (group.rows.length === 0) continue;
      if (group.from !== null) {
        lines.push(`<li class="st-group">Inherited from <a href="${escapeHtml(pageOf(group.from.slug))}">${text(group.from.title)}</a></li>`);
      }
      for (const row of group.rows) lines.push(...rowLines(row, path));
    }
    lines.push('</ul>');
  }
  const missing = view.requiredWithoutProperty;
  if (missing.length > 0) {
    const what = missing.length === 1 ? 'this name' : 'these names';
    lines.push(`<p class="st-note">Also required: ${names(missing).join(', ')}. The schema defines no property with ${what}.</p>`);
  }
  // The page says the rule for its own schema in both cases. Under an open row, only the restriction is said:
  // "allowed" is the rule of JSON Schema if a schema is silent, and the sentence at the end of every level is noise.
  if (path.length === 0 || !view.additionalProperties) {
    lines.push(`<p class="st-note">Additional properties are ${view.additionalProperties ? 'allowed' : 'not allowed'}.</p>`);
  }
  return lines;
}

/** True if at least one row of the view opens. */
function hasBranch(view: ObjectView): boolean {
  return view.groups.some(group => group.rows.some(row => row.child !== null));
}

/**
 * The block for a page. The class `not-content` keeps the Markdown styles of Starlight off the tree.
 * The toolbar is hidden until the script of the site shows it, because its buttons need the script.
 */
export function renderTree(view: ObjectView): string {
  const lines = ['<div class="schema-tree not-content" data-schema-tree>'];
  if (hasBranch(view)) {
    lines.push(
      '<div class="st-toolbar" hidden>'
      + '<button type="button" data-st-action="expand">Expand all</button>'
      + '<button type="button" data-st-action="collapse">Collapse all</button>'
      + '</div>',
    );
  }
  lines.push(...viewLines(view, []), '</div>');
  return lines.join('\n');
}
