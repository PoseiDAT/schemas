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

    tree.addEventListener('click', (event) => {
      const head = event.target.closest('.st-head');
      if (head === null || event.target.closest('a') !== null) return;
      const row = head.parentElement;
      if (!row.classList.contains('st-branch')) return;
      // A drag over the name selects it for a copy. That is not a click on the row.
      const selection = getSelection();
      if (selection !== null && !selection.isCollapsed && head.contains(selection.anchorNode)) return;
      const details = row.querySelector(':scope > details');
      if (details !== null) details.open = !details.open;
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
