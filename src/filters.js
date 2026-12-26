// Shared lookup controls for transaction forms and master lists.
(() => {
  const norm = (v) =>
    String(v ?? '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}]/gu, '');
  const matches = (str, q) =>
    q
      .trim()
      .split(/\s+/)
      .every((word) => norm(str).includes(norm(word)));
  const glass =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>';
  const searchBox = (name, hint) =>
    '<div class="findBox">' +
    glass +
    '<input type="search" autocomplete="off" aria-label="' +
    esc(name) +
    '" placeholder="' +
    esc(hint) +
    '"><button type="button" aria-label="Clear search" hidden>×</button></div>';
  const lookupIds = /^(who|item|finished|proc|m\d+|p\d+)$/;
  let active = null,
    seq = 0;
  function attach(s, parties = null) {
    const filter = s.closest('.filterFields');
    const label = filter ? s.parentElement : s.closest('label');
    if (!label || s.dataset.lookup) return;
    s.dataset.lookup = '1';
    const name = label.firstChild.textContent.trim();
    const wrap = document.createElement('div');
    wrap.className = 'lookup';
    const uid = 'choices-' + ++seq;
    wrap.innerHTML =
      searchBox(name, parties || filter ? s.options[0].text : 'Search ' + name.toLowerCase()) +
      '<div class=suggestions id="' +
      uid +
      '" role=listbox hidden></div>';
    label.append(wrap);
    label.classList.remove('phoneChoice');
    label.querySelector('.phoneValue')?.remove();
    s.hidden = true;
    const input = wrap.querySelector('input'),
      clear = wrap.querySelector('button'),
      panel = wrap.lastElementChild;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', uid);
    input.id = 'find-' + (s.id || uid);
    if (!filter) label.htmlFor = input.id;
    let index = -1,
      items = [];
    function close() {
      panel.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      input.value = s.selectedOptions[0]?.text || '';
      input.title = input.value;
      clear.hidden = true;
      if (active === close) active = null;
    }
    function choose(j) {
      if (!items[j]) return;
      const before = s.selectedIndex;
      s.selectedIndex = items[j].i;
      close();
      input.blur();
      if (before !== s.selectedIndex) s.dispatchEvent(new Event('change', { bubbles: true }));
      close();
      if (s.isConnected && !parties && !filter) calc();
    }
    function mark() {
      Array.from(panel.children).forEach((el, j) => el.classList.toggle('highlight', j === index));
      const el = panel.children[index];
      if (el) {
        input.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }
    function render(query) {
      const contacts =
        s.id === 'who'
          ? supplier || (one('opening') && $('#side').selectedIndex)
            ? d.suppliers
            : d.customers
          : null;
      const products =
        (filter && name === 'Item') || /^(item|finished|m\d+)$/.test(s.id)
          ? new Map(d.items.map((r) => [r[0], r]))
          : null;
      items = Array.from(s.options, (o, i) => {
        const m = products?.get(o.value),
          p = parties ? parties.find((row) => row[0] === o.value) : contacts?.[i];
        const detail = m
          ? 'IT-' + m[6] + ' · ' + m[2] + ' · ' + money(m[5])
          : p
            ? [p[1], p[2], p[3]].filter(Boolean).join(' · ')
            : '';
        return { i, text: o.text, detail, code: m ? String(m[6]) : '' };
      }).filter((o) => {
        const prefix = norm(query);
        if (!prefix) return true;
        if ((parties || filter) && o.i === 0) return false;
        return (
          norm(o.text).startsWith(prefix) ||
          (o.code && (o.code.startsWith(prefix) || ('it' + o.code).startsWith(prefix)))
        );
      });
      index = -1;
      input.removeAttribute('aria-activedescendant');
      panel.innerHTML =
        items
          .map(
            (o, j) =>
              '<div role=option id="' +
              uid +
              '-' +
              j +
              '" data-index="' +
              j +
              '" aria-selected="' +
              (o.i === s.selectedIndex) +
              '"><strong>' +
              esc(o.text) +
              '</strong>' +
              (o.detail ? '<small>' + esc(o.detail) + '</small>' : '') +
              '</div>',
          )
          .join('') || '<p>No matches. Try a shorter search.</p>';
      panel.hidden = false;
      panel.scrollTop = 0;
      input.setAttribute('aria-expanded', 'true');
      clear.hidden = !input.value;
    }
    function open() {
      if (!panel.hidden) return;
      active?.();
      active = close;
      input.value = '';
      render('');
      requestAnimationFrame(() => {
        if (!panel.hidden) panel.scrollIntoView({ block: 'nearest' });
      });
    }
    input.onfocus = open;
    input.onclick = open;
    input.oninput = (e) => {
      e.stopPropagation();
      render(input.value);
    };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        input.blur();
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        choose(Math.max(index, 0));
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        open();
        index = Math.min(items.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1)));
        mark();
      }
    };
    input.onblur = () => {
      if (!panel.hidden) close();
    };
    wrap.onmousedown = (e) => {
      if (e.target !== input) e.preventDefault();
    };
    wrap.onclick = (e) => {
      if (e.target === input) return;
      e.preventDefault();
      const option = e.target.closest('[data-index]');
      if (option) choose(+option.dataset.index);
      if (e.target === clear) {
        input.focus();
        input.value = '';
        render('');
      }
    };
    s.addEventListener('change', close);
    new MutationObserver(close).observe(s, { childList: true });
    close();
  }
  // Keep underlying data and row indexes intact while filtering.
  function toolbar(anchor, rows, config) {
    if (!anchor || anchor.dataset.filters) return;
    anchor.dataset.filters = '1';
    const box = document.createElement('div');
    box.className = 'filters';
    const fields = (config.fields || []).filter((f) => f);
    box.innerHTML =
      '<div class=filterFields><div><strong>' +
      config.name +
      '</strong>' +
      searchBox(config.name, config.placeholder) +
      '</div>' +
      fields
        .map(
          ([name, get]) =>
            '<div><strong>' +
            name +
            '</strong><select aria-label="' +
            name +
            '"><option value="">All</option>' +
            [...new Set(rows.map(get).filter(Boolean))]
              .sort()
              .map((v) => '<option>' + esc(v) + '</option>')
              .join('') +
            '</select></div>',
        )
        .join('') +
      '</div><div class=filterStatus><small aria-live=polite></small><button type=button>Clear filters</button></div>';
    anchor.before(box);
    const search = box.querySelector('input'),
      selects = [...box.querySelectorAll('select')],
      clear = box.querySelector('.findBox button'),
      reset = box.querySelector('.filterStatus button');
    const update = () => {
      let count = 0,
        hidden = 0;
      rows.forEach((r) => {
        const visible =
          matches(r.text, search.value) &&
          selects.every((s, i) => !s.value || s.value === String(fields[i][1](r)));
        r.el.hidden = !visible;
        if (visible) count++;
        else if (
          r.el.matches('[aria-pressed=true]') ||
          r.el.querySelector(':checked') ||
          [...r.el.querySelectorAll('input[id^="b"]')].some((el) => +el.value > 0)
        )
          hidden++;
      });
      clear.hidden = !search.value;
      reset.disabled = !search.value && !selects.some((s) => s.value);
      box.querySelector('.filterStatus small').textContent =
        (count ? count + ' of ' + rows.length + ' shown' : 'No matches. Try clearing the filters.') +
        (hidden ? ' · ' + hidden + ' selected but hidden' : '');
    };
    box.oninput = (e) => {
      e.stopPropagation();
      update();
    };
    box.onchange = update;
    box.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target === search) e.preventDefault();
    };
    search.onkeydown = (e) => {
      if (e.key === 'Enter') e.preventDefault();
    };
    clear.onclick = () => {
      search.value = '';
      update();
      search.focus();
    };
    for (const select of selects)
      if (['Process', 'Item', 'Document', 'Area / address'].includes(select.getAttribute('aria-label')))
        attach(select);
    reset.onclick = () => {
      search.value = '';
      selects.forEach((s) => {
        s.value = '';
        s.dispatchEvent(new Event('change'));
      });
      update();
    };
    update();
  }
  function mastersSearch() {
    const a = $('main>section>.scroll');
    if (!a || a.dataset.filters) return;
    const rows = [...a.querySelectorAll('tr')]
      .slice(1)
      .map((el, i) => ({ el, data: d[k][i], text: d[k][i].join(' ') + ' ' + el.textContent }));
    const items = one('items'),
      process = one('process');
    toolbar(a, rows, {
      name: 'Search ' + title.toLowerCase(),
      placeholder: items
        ? 'Name, item code or HSN'
        : process
          ? 'Process name'
          : 'Name, address, phone or GSTIN',
      fields: items
        ? [
            ['Category', (r) => r.data[1]],
            ['Unit', (r) => r.data[2]],
          ]
        : process
          ? []
          : [
              ['Area / address', (r) => r.data[1]],
              ['GSTIN', (r) => (r.data[2] ? 'Entered' : 'Missing')],
            ],
    });
  }
  function pending() {
    const body = $('#body>section');
    if (!body || body.dataset.ready || !src.length || !(flow || cash || one('incoming'))) return;
    body.dataset.ready = 'yes';
    const inv = one('invoice'),
      incoming = one('incoming');
    const entries = inv
      ? [...new Set(src.map((x) => x.originId))].map((id) => src.filter((x) => x.originId === id))
      : src.map((x) => [x]);
    const els = inv
      ? [...body.querySelectorAll('.dc')]
      : incoming
        ? []
        : [...body.querySelectorAll('tr')].slice(1);
    let anchor = inv ? els[0] : body.querySelector('.scroll');
    if (incoming) {
      const select = $('#source');
      select.closest('.grid').hidden = true;
      anchor = document.createElement('div');
      anchor.className = 'pendingChoices';
      body.querySelector('#entry').before(anchor);
      entries.forEach(([x], i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML =
          '<span><strong>' +
          esc(x.ref) +
          ' · ' +
          esc(x.item) +
          '</strong><small>' +
          esc(x.process) +
          ' · ' +
          esc(x.date) +
          '</small></span><b>' +
          x.left +
          ' ' +
          esc(x.u) +
          ' left</b>';
        b.setAttribute('aria-pressed', select.selectedIndex === i);
        b.onclick = () => {
          if (select.selectedIndex === i && $('#q')) {
            $('#q').focus();
            return;
          }
          if (N('q') && !confirm('Switch DC and clear the unadded quantity?')) return;
          select.selectedIndex = i;
          entry();
          els.forEach((e, j) => e.setAttribute('aria-pressed', j === i));
          body.querySelector('.filters').onchange();
          if (innerWidth <= 700) $('#entry').scrollIntoView({ block: 'start' });
        };
        anchor.append(b);
        els.push(b);
      });
    }
    const rows = entries.map((list, i) => ({
      el: els[i],
      x: list[0],
      text: list
        .map((x) =>
          [
            x.ref,
            x.origin,
            x.job,
            x.item,
            x.process,
            x.date,
            x.fy,
            'IT-' + d.items.find((m) => m[0] === x.item)?.[6],
          ].join(' '),
        )
        .join(' '),
    }));
    const label = one('sales')
      ? 'purchase orders'
      : incoming
        ? 'supplier DCs'
        : inv
          ? 'delivery challans'
          : cash
            ? 'bills'
            : 'job orders';
    toolbar(anchor, rows, {
      name: 'Search ' + label,
      placeholder: cash
        ? 'Bill number or document'
        : inv
          ? 'DC, reference or item'
          : one('sales')
            ? 'PO, sales order or item'
            : incoming
              ? 'DC number or item'
              : 'Job number, reference or item',
      fields: [
        cash
          ? ['Document', (r) => r.x.ref]
          : inv
            ? ['DC date', (r) => r.x.date]
            : ['Process', (r) => r.x.process],
        one('returns')
          ? ['Return type', (r) => (r.x.ref.includes('Scrap') ? 'Scrap' : 'Material')]
          : !cash && !inv
            ? ['Item', (r) => r.x.item]
            : null,
        new Set(src.map((x) => x.fy)).size > 1 ? ['Financial year', (r) => r.x.fy] : null,
      ],
    });
  }
  function update() {
    for (let s of main.querySelectorAll('select:not([data-lookup])')) if (lookupIds.test(s.id)) attach(s);
    if (master && !one('opening')) mastersSearch();
    else pending();
    const table = dlg.querySelector(':scope > .scroll');
    if (table && !table.dataset.filters && table.querySelector('th')?.textContent === 'Number') {
      const logs = d.log.filter((r) => r.k === k);
      toolbar(
        table,
        [...table.querySelectorAll('tr')]
          .slice(1)
          .map((el, i) => ({
            el,
            x: logs[i],
            text: [el.textContent, ...Object.values(logs[i].f), ...logs[i].picked.map((x) => x.item)].join(
              ' ',
            ),
          })),
        {
          name: 'Search saved records',
          placeholder: 'Number, name, item or date',
          fields: [['Financial year', (r) => r.x.fy]],
        },
      );
    }
  }
  if (document.body.classList.contains('reporting')) {
    window.attachPartyLookup = attach;
    return;
  }
  const observer = new MutationObserver(update);
  for (let root of [main, dlg]) observer.observe(root, { subtree: true, childList: true });
  update();
})();
