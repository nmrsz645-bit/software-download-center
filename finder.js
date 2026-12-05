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

  const tokenize = (value) => value.normalize('NFKC').toLowerCase().split(/[\s+、，,]+/).filter(Boolean);
  const normalize = (value) => tokenize(value).join('');
  const products = entries.map((entry) => ({
    entry,
    category: entry.dataset.category,
    name: normalize(entry.querySelector('h3').textContent),
    aliases: (entry.dataset.aliases || '').split(/\s+/).map(normalize).filter(Boolean),
    description: normalize(entry.querySelector('.finder-description')?.textContent || ''),
    versionLabel: entry.querySelector('.finder-version'),
    metadata: document.getElementById('finder-info-' + entry.id)?.querySelector('.meta')
  }));

  function matchesShortName(name, query) {
    if (query.length >= name.length) return false;
    // Keep both parts in order without matching isolated characters.
    for (let split = 2; split <= query.length - 2; split++) {
      const first = name.indexOf(query.slice(0, split));
      if (first !== -1 && name.includes(query.slice(split), first + split)) return true;
    }
    return false;
  }

  function searchScore(product, query, terms) {
    if (!query) return 1;
    const { name, aliases, description } = product;
    const labels = [name, ...aliases];
    const matchesLabel = (term) => labels.some((label) => label.includes(term));
    if (name === query || aliases.includes(query)) return 4;
    if (matchesLabel(query)) return 3;

    const aliasWithQualifier = aliases.some((alias) =>
      alias.length >= 2 && query.length - alias.length >= 2 &&
      query.startsWith(alias) && name.includes(query.slice(alias.length))
    );
    if (matchesShortName(name, query) || aliasWithQualifier || terms.every(matchesLabel)) return 2;
    if (description.includes(query) || aliases.join('').includes(query) ||
        terms.every((term) => matchesLabel(term) || description.includes(term))) return 1;
    return 0;
  }

  function render() {
    const terms = tokenize(search.value);
    const query = terms.join('');
    const showExcerpt = !query && !category && !expanded;
    const matches = products
      .filter((product) => !category || product.category === category)
      .map((product) => ({ entry: product.entry, score: searchScore(product, query, terms) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .map(({ entry }) => entry);
    const visible = new Set(showExcerpt ? matches.slice(0, initialCount) : matches);
    for (const entry of entries) entry.hidden = !visible.has(entry);
    results.append(...matches);

    status.textContent = matches.length
      ? '共 ' + matches.length + ' 款软件'
      : '没有找到软件，试试其他名称或切换到「全部」。';
    results.hidden = matches.length === 0;
    more.hidden = Boolean(query || category) || entries.length <= initialCount;
    more.textContent = expanded ? '收起列表' : '查看全部 ' + entries.length + ' 款';
    more.setAttribute('aria-expanded', String(expanded));
    for (const button of categories) {
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    }
  }

  function revealLinkedProduct() {
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const target = document.getElementById(id);
    const resource = target?.closest('.finder-product-resource');
    if (resource) {
      resource.closest('.finder-resources').open = true;
      resource.open = true;
      requestAnimationFrame(() => target.scrollIntoView());
      return;
    }
    const entry = target?.closest('.product-entry');
    if (!entry || !entry.hidden) return;
    search.value = '';
    category = '';
    expanded = true;
    render();
    requestAnimationFrame(() => entry.scrollIntoView());
  }

  function setupLiveAssistantDownloads() {
    const dialog = document.getElementById('ailive-download-dialog');
    if (typeof dialog?.showModal !== 'function') return;

    const trigger = document.getElementById('ailive-independent-gpu-download');
    const packages = [
      [document.getElementById('ailive-independent-download'), 'ailive-choice-cpu'],
      [trigger, 'ailive-choice-gpu']
    ];
    for (const [source, id] of packages) {
      const choice = document.getElementById(id);
      const size = choice.querySelector('.download-variant-size');
      const sync = () => {
        const bytes = Number(source.dataset.packageSize);
        choice.href = source.href;
        size.textContent = Number.isSafeInteger(bytes) && bytes > 0
          ? (bytes / 1e9).toFixed(2) + ' GB'
          : '大小待确认';
      };
      sync();
      new MutationObserver(sync).observe(source, { attributes: true, attributeFilter: ['href', 'data-package-size'] });
      choice.addEventListener('click', () => dialog.close());
    }

    dialog.hidden = false;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
      dialog.showModal();
    });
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

  for (const { metadata, versionLabel } of products) {
    if (!metadata || !versionLabel) continue;
    const updateVersion = () => {
      versionLabel.textContent = metadata.textContent.match(/\bv\d+(?:\.\d+){1,3}\b/i)?.[0] || '';
    };
    updateVersion();
    new MutationObserver(updateVersion).observe(metadata, { childList: true, characterData: true, subtree: true });
  }
  controls.hidden = false;
  setupLiveAssistantDownloads();
  render();
  revealLinkedProduct();
})();
