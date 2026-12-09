/* eslint-env browser */
/*
 * Small additions to the tree of properties on a reference page (the element with data-schema-tree).
 * The tree works without this script. The script adds two things:
 * the buttons "Expand all" and "Collapse all", and a link to one property that opens the rows above it.
 */
(() => {
  const trees = document.querySelectorAll('[data-schema-tree]');
  if (trees.length === 0) return;

  for (const tree of trees) {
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
})();
