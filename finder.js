(() => {
  'use strict';

  const finder = document.getElementById('camel-software-finder');
  const controls = finder.querySelector('.finder-controls');
  const search = finder.querySelector('input[type="search"]');
  const categories = [...finder.querySelectorAll('.finder-categories button')];
  const status = finder.querySelector('.finder-status');
  const results = finder.querySelector('.finder-results');
  const more = finder.querySelector('.finder-more');
  const entries = [...finder.querySelectorAll('.product-entry')];
  const initialCount = 6;
  let category = '';
  let expanded = false;

  const normalize = (value) => value.normalize('NFKC').toLowerCase().replace(/[\s+、，,]/g, '');
  const products = entries.map((entry) => ({
    entry,
    category: entry.dataset.category,
    searchable: [
      entry.querySelector('h3').textContent,
      entry.querySelector('.finder-description').textContent,
      entry.dataset.aliases || ''
    ].map(normalize)
  }));

  function render() {
    const query = normalize(search.value);
    const showExcerpt = !query && !category && !expanded;
    let matches = 0;

    for (const product of products) {
      const matchesCategory = !category || product.category === category;
      const matchesQuery = product.searchable.some((value) => value.includes(query));
      const matchesFilters = matchesCategory && matchesQuery;
      if (matchesFilters) matches += 1;
      product.entry.hidden = !matchesFilters || (showExcerpt && matches > initialCount);
    }

    status.textContent = matches
      ? '共 ' + matches + ' 款软件'
      : '没有找到软件，试试其他名称或切换到「全部」。';
    results.hidden = matches === 0;
    more.hidden = Boolean(query || category) || entries.length <= initialCount;
    more.textContent = expanded ? '收起列表' : '查看全部 ' + entries.length + ' 款';
    more.setAttribute('aria-expanded', String(expanded));
    for (const button of categories) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
  }

  function syncVersions() {
    for (const entry of entries) {
      const metadata = entry.querySelector('.meta');
      const version = metadata.textContent.match(/\bv\d+(?:\.\d+){1,3}\b/i)?.[0] || '';
      entry.querySelector('.finder-version').textContent = version;
    }
  }

  function revealLinkedProduct() {
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const entry = document.getElementById(id)?.closest('.product-entry');
    if (!entry || !entry.hidden) return;
    search.value = '';
    category = '';
    expanded = true;
    render();
    requestAnimationFrame(() => entry.scrollIntoView());
  }

  search.addEventListener('input', render);
  for (const button of categories) {
    button.addEventListener('click', () => {
      category = button.dataset.category;
      render();
    });
  }
  more.addEventListener('click', (event) => {
    expanded = !expanded;
    render();
    if (expanded && event.detail === 0) {
      entries[initialCount].querySelector('a.download').focus();
    }
  });
  window.addEventListener('hashchange', revealLinkedProduct);

  const versionObserver = new MutationObserver(syncVersions);
  for (const metadata of finder.querySelectorAll('.meta')) {
    versionObserver.observe(metadata, { childList: true, characterData: true, subtree: true });
  }
  syncVersions();
  controls.hidden = false;
  render();
  revealLinkedProduct();
})();
