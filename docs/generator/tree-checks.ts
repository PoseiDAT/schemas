import assert from 'node:assert/strict';

/** Checks of the HTML block of a tree of properties. The tests of the fixtures and of the real schemas share them. */

/** Fails if a tag closes another tag than the one that is open, or if a tag stays open. */
export function assertBalanced(html: string): void {
  const open: string[] = [];
  for (const match of html.matchAll(/<(\/?)([a-z0-9]+)(?:\s[^>]*)?>/g)) {
    const [, slash, name] = match;
    if (slash === '') open.push(name);
    else assert.equal(open.pop(), name, `</${name}> closes another tag near index ${match.index}`);
  }
  assert.deepEqual(open, []);
}

export const idsOf = (html: string) => [...html.matchAll(/ id="([^"]*)"/g)].map(match => match[1]);

/** The text of the block as a reader without the stylesheet gets it, with each run of white space as one space. */
export function textOf(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fails unless the HTML is one block that Markdown passes through as it is:
 * no blank line, each line starts with a tag, the tags are balanced, and each id occurs one time.
 * A summary holds only the name of its switch, so no link is inside a button.
 */
export function assertTreeBlock(html: string, where = 'the tree'): void {
  assert.match(html, /^<div class="schema-tree not-content" data-schema-tree>\n/, where);
  assert.match(html, /\n<\/div>$/, where);
  assert.doesNotMatch(html, /\n\s*\n/, `${where}: a blank line ends an HTML block in Markdown`);
  for (const line of html.split('\n')) assert.match(line, /^</, `${where}: the line does not start with a tag: ${line}`);
  assertBalanced(html);
  const ids = idsOf(html);
  assert.equal(new Set(ids).size, ids.length, `${where}: an id occurs two times`);
  for (const id of ids) assert.match(id, /^[A-Za-z][A-Za-z0-9_.~-]*$/, `${where}: the id "${id}" needs encoding in an address`);
  for (const match of html.matchAll(/<summary>(.*?)<\/summary>/gs)) {
    assert.match(match[1], /^<span class="st-sr">[^<]+<\/span>$/, `${where}: a summary holds more than its name`);
  }
  assert.equal(html.split('<details').length, html.split('<summary>').length, `${where}: a details has no summary`);
}
