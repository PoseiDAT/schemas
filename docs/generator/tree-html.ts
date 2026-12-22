import type { Code, Fact, ObjectView, RowChild, TreeRow, TypePart } from './types.ts';

/**
 * Renders the tree of properties as one block of HTML for a Markdown page.
 *
 * Markdown ends an HTML block at the first blank line, and it reads an indented
 * line as code. So every line of the block starts with a tag, and no line is blank.
 * Each text goes through `text` or `code`, which also put it on one line.
 *
 * The text of the block must read well without the stylesheet, because the search
 * of the site, a copy of the page and a screen reader all take the text as it is here.
 * So each space and each colon between two parts is in the HTML and not in the stylesheet.
 */

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** One line of escaped words, for a description or a label. */
const text = (value: string) => escapeHtml(value.replace(/\s+/g, ' ').trim());

/**
 * One line with a literal value of the data: a name, a code, a pattern, a default.
 * It keeps every space of the value, and a line break shows as \n.
 */
const literal = (value: string) => escapeHtml(value.replace(/\r\n|\r|\n/g, '\\n'));

const code = (value: string) => `<code>${literal(value)}</code>`;

const pageOf = (slug: string) => `/reference/${slug}/`;

/** A name as a part of an id: a character that is not a letter, a digit, _ or - becomes its code point between two ~. */
const idPart = (name: string) =>
  name.replace(/[^A-Za-z0-9_-]/g, char => `~${(char.codePointAt(0) ?? 0).toString(16)}~`);

/** The id of a row. The path of names makes it unique on a page. */
export function rowId(path: string[]): string {
  return 'p-' + path.map(idPart).join('.');
}

/** The id of the label over the rows that a page inherits from the schema with this slug. */
export function groupId(slug: string): string {
  return 'inherited-' + slug.replace(/[^A-Za-z0-9_-]/g, '-');
}

/** Each id of the block that is in use, with a description of the element that has it. */
type Ids = Map<string, string>;

function claim(ids: Ids, id: string, what: string): void {
  const earlier = ids.get(id);
  if (earlier !== undefined) throw new Error(`The tree of properties has the id "${id}" two times: for ${earlier} and for ${what}`);
  ids.set(id, what);
}

function partHtml(part: TypePart): string {
  const escaped = escapeHtml(part.text.replace(/\s+/g, ' '));
  return part.slug === undefined ? escaped : `<a href="${escapeHtml(pageOf(part.slug))}">${escaped.trim()}</a>`;
}

function factHtml(fact: Fact): string {
  const values = fact.code ? fact.values.map(code).join(' ') : text(fact.values.join(', '));
  return `<span class="st-fact"><span class="st-fact-label">${text(fact.label)}:</span> <span class="st-fact-values">${values}</span></span>`;
}

function flagHtml(row: TreeRow): string {
  if (row.required) return ' <span class="st-flag st-required">required</span>';
  if (row.choice) return ' <span class="st-flag st-choice">one of</span>';
  return '';
}

/**
 * The lines that describe a row: its head, its description and its facts.
 * The link to the row is after the type, and it starts with a no-break space, so that it never starts a line of its own.
 * The search of the site does not index the link.
 */
function headLines(row: TreeRow, id: string): string[] {
  const anchor = `<a class="st-anchor" href="#${escapeHtml(id)}" aria-label="Link to the property ${text(row.name)}" data-pagefind-ignore>&nbsp;#</a>`;
  const type = `<span class="st-type">${row.type.map(partHtml).join('').trim()}${anchor}</span>`;
  const lines = [`<div class="st-head"><code class="st-name">${literal(row.name)}</code> ${type}${flagHtml(row)}</div>`];
  if (row.description.trim() !== '') lines.push(`<div class="st-desc">${text(row.description)}</div>`);
  if (row.facts.length > 0) lines.push(`<div class="st-facts">${row.facts.map(factHtml).join(' ')}</div>`);
  return lines;
}

const codeList = (codes: Code[]) => [
  '<dl class="st-codes">',
  ...codes.map(item => `<div><dt>${code(item.code)}</dt> <dd>${text(item.meaning)}</dd></div>`),
  '</dl>',
];

/**
 * The codes of a referenced enum. If the row already lists the codes, only the codes with a meaning get a line.
 * In the other case: if at least half of the codes have a meaning, each code gets a line.
 * If not, the codes show side by side, and only the codes with a meaning get a line below them.
 */
function codesLines(child: RowChild & { kind: 'codes' }): string[] {
  const withMeaning = child.codes.filter(item => item.meaning !== '');
  if (withMeaning.length === 0) return [`<p class="st-chips">${child.codes.map(item => code(item.code)).join(' ')}</p>`];
  if (child.listed) return codeList(withMeaning);
  if (withMeaning.length * 2 >= child.codes.length) return codeList(child.codes);
  return [`<p class="st-chips">${child.codes.map(item => code(item.code)).join(' ')}</p>`, ...codeList(withMeaning)];
}

function rowLines(row: TreeRow, parent: string[], ids: Ids): string[] {
  const path = [...parent, row.name];
  const id = rowId(path);
  claim(ids, id, `the property ${path.join(' > ')}`);
  const head = headLines(row, id);
  if (row.child === null) return [`<li class="st-row" id="${escapeHtml(id)}">`, ...head, '</li>'];
  // The switch of the row is a small button of its own, after the text of the row. So the links of the row
  // are plain links, and the name of the button is short. The script lets a click on the head do the same.
  // The search of the site (Pagefind) does not index what is under an open row. A search for a property
  // then finds the page of the schema that defines the property, and not every page that shows it in a nested row.
  const what = row.child.kind === 'object' ? 'Properties' : 'Codes';
  return [
    `<li class="st-row st-branch" id="${escapeHtml(id)}">`,
    ...head,
    '<details data-pagefind-ignore>',
    `<summary><span class="st-sr">${what} of ${text(row.name)}</span></summary>`,
    '<div class="st-children">',
    ...(row.child.kind === 'object' ? viewLines(row.child.view, path, ids) : codesLines(row.child)),
    '</div>',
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

function viewLines(view: ObjectView, path: string[], ids: Ids): string[] {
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
        // Only the label of the page itself has an id. The same schema can open under more than one row.
        let id = '';
        if (path.length === 0) {
          claim(ids, groupId(group.from.slug), `the rows inherited from ${group.from.slug}`);
          id = ` id="${escapeHtml(groupId(group.from.slug))}"`;
        }
        lines.push(`<li class="st-group"${id}>Inherited from <a href="${escapeHtml(pageOf(group.from.slug))}">${text(group.from.title)}</a></li>`);
      }
      for (const row of group.rows) lines.push(...rowLines(row, path, ids));
    }
    lines.push('</ul>');
  }
  const missing = view.requiredWithoutProperty;
  if (missing.length > 0) {
    const what = missing.length === 1 ? 'this name' : 'these names';
    lines.push(`<p class="st-note">Also required: ${names(missing).join(', ')}. The schema defines no property with ${what}.</p>`);
  }
  // Every object says its rule, the page itself and each object under an open row.
  lines.push(`<p class="st-note">Additional properties are ${view.additionalProperties ? 'allowed' : 'not allowed'}.</p>`);
  return lines;
}

/** True if at least one row of the view opens. */
function hasBranch(view: ObjectView): boolean {
  return view.groups.some(group => group.rows.some(row => row.child !== null));
}

/**
 * The block for a page. The class `not-content` keeps the Markdown styles of Starlight off the tree.
 * The toolbar is hidden until the script of the site shows it, because its buttons need the script.
 * Fails if two elements of the block get the same id.
 */
export function renderTree(view: ObjectView): string {
  const lines = ['<div class="schema-tree not-content" data-schema-tree>'];
  if (hasBranch(view)) {
    lines.push(
      '<div class="st-toolbar" hidden data-pagefind-ignore>'
      + '<button type="button" data-st-action="expand">Expand all</button> '
      + '<button type="button" data-st-action="collapse">Collapse all</button>'
      + '</div>',
    );
  }
  lines.push(...viewLines(view, [], new Map()), '</div>');
  return lines.join('\n');
}
