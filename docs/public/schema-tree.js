/* eslint-env browser */
/*
 * Small additions to the tree of properties on a reference page (the element with data-schema-tree).
 * The tree works without this script: the arrow of a row opens and closes it.
 * The script adds four things:
 * - the buttons "Expand all" and "Collapse all"
 * - a click on the head of a row opens and closes the row, as its arrow does
 * - a link to one property opens the rows above it
 * - a print of the page shows every row open
 */
(() => {
  const trees = document.querySelectorAll('[data-schema-tree]');
  if (trees.length === 0) return;

  for (const tree of trees) {
    // The stylesheet shows a pointer on the heads only if the script is there.
    tree.dataset.stReady = '';

    // Where the pointer went down, to tell a click from a drag.
    let down = null;
    tree.addEventListener('pointerdown', (event) => {
      down = [event.clientX, event.clientY];
    });
    tree.addEventListener('click', (event) => {
      const head = event.target.closest('.st-head');
      if (head === null || event.target.closest('a') !== null) return;
      // A row that does not open has no details element.
      const details = head.parentElement.querySelector(':scope > details');
      if (details === null) return;
      // A drag over the name selects it for a copy. That is not a click on the row.
      if (down !== null && Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 4) return;
      // A double click selects a word: its second click puts the row back. A third click selects the line.
      if (event.detail > 2) return;
      details.open = !details.open;
    });

    const toolbar = tree.querySelector('.st-toolbar');
    if (toolbar === null) continue;
    toolbar.hidden = false;
    toolbar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-st-action]');
      if (button === null) return;
      const open = button.dataset.stAction === 'expand';
      for (const details of tree.querySelectorAll('details')) details.open = open;
    });
  }

  // The address of the page can name a property that is inside closed rows. Open them, then go to the property.
  const reveal = () => {
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    if (id === '') return;
    const row = document.getElementById(id);
    if (row === null || row.closest('[data-schema-tree]') === null) return;
    let closed = false;
    for (let parent = row.parentElement; parent !== null; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS' && !parent.open) {
        parent.open = true;
        closed = true;
      }
    }
    if (closed) row.scrollIntoView();
  };
  reveal();
  addEventListener('hashchange', reveal);

  // Paper has no switch. Open every row for the print, and put each row back after it.
  let before = null;
  addEventListener('beforeprint', () => {
    // A second print without the end of the first one must not lose the saved state.
    if (before !== null) return;
    before = [];
    for (const details of document.querySelectorAll('[data-schema-tree] details')) {
      before.push([details, details.open]);
      details.open = true;
    }
  });
  addEventListener('afterprint', () => {
    for (const [details, open] of before ?? []) details.open = open;
    before = null;
  });
})();
