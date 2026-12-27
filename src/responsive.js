(() => {
  const small = matchMedia(
    '(max-width:700px), (pointer:coarse) and (max-width:930px) and (max-height:500px)',
  );
  function fitPaper() {
    document.documentElement.style.setProperty(
      '--paper-scale',
      Math.min(1, (document.documentElement.clientWidth - 40) / 726),
    );
  }
  fitPaper();
  listen(window, 'resize', fitPaper);
  const glyphs = [
    'M4 5h16v15H4z M4 10h16 M9 5v15',
    'M5 3h14v18l-4-2-3 2-3-2-4 2z M9 9h6 M9 13h4',
    'M3 12a9 9 0 1 0 3-6L3 9 M3 4v5h5 M12 7v6l4 2',
    'M3 21h18 M5 21V4h10v17 M15 10h5v11 M8 8h1 M11 8h1 M8 12h1 M11 12h1 M9 21v-5h2v5',
  ];
  function action(text, n, fn) {
    let b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + glyphs[n] + '"/></svg>' + text;
    b.onclick = fn;
    return b;
  }
  const bar = document.createElement('div'),
    head = document.createElement('div');
  bar.id = 'phoneBar';
  head.id = 'phoneHead';
  const isReport = k === 'reports',
    isSettings = k === 'settings';
  const page = document.createElement('select');
  page.setAttribute(
    'aria-label',
    isSettings
      ? 'Choose setting'
      : isReport
        ? 'Choose report'
        : master
          ? 'Choose master'
          : 'Choose transaction',
  );
  const choices = isSettings
    ? sections
    : isReport
      ? types.map(([key, t]) => [key, t])
      : menu.map((o) => [o.key, o.t]);

  for (const [key, t] of choices) page.add(new Option(t, key));
  const syncPage = () =>
    (page.value = isSettings ? sections[settingsIndex()][0] : isReport ? types[mode][0] : k);
  syncPage();
  listen(window, 'hashchange', syncPage);
  listen(window, 'pageshow', syncPage);
  page.onchange = () => {
    const dest = page.value;
    if (isReport || isSettings) location.hash = dest;
    else {
      syncPage();
      if (dest !== k) go(dest);
    }
  };
  head.innerHTML = '<b>' + 'UA' + '</b>';
  head.append(page);
  const exit = action('', 2, signOut);
  exit.setAttribute('aria-label', 'Sign out');
  exit.querySelector('path').setAttribute('d', 'M10 3H4v18h6M14 7l5 5-5 5M8 12h11');
  head.append(exit);
  $('header').append(head);
  document.body.append(bar);
  function switchTab(section, defaultPage) {
    if (section !== (isSettings ? 'settings' : isReport ? 'reports' : master ? 'masters' : 'transactions'))
      return go(defaultPage);
    page.focus();
    try {
      page.showPicker();
    } catch {
      page.focus();
    }
  }
  const home = action('Home', 0, () => navigateTo(paths.home));
  home.querySelector('path').setAttribute('d', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z');
  bar.append(home);
  const transactions = action('Entries', 1, () => switchTab('transactions', 'sales'));
  const mastersBtn = action('Masters', 0, () => switchTab('masters', 'items'));
  if (!isSettings && !isReport) (master ? mastersBtn : transactions).className = 'active';
  bar.append(transactions, mastersBtn);
  const reports = action('Reports', 3, () => switchTab('reports', 'reports'));
  if (k === 'reports') reports.className = 'active';
  bar.append(reports);
  const settings = action('Settings', 0, () => switchTab('settings', 'settings'));
  settings.querySelector('path').setAttribute('d', 'M3 6h18M3 12h18M3 18h18M7 4v4M16 10v4M9 16v4');
  if (isSettings) settings.className = 'active';
  bar.append(settings);
  if ((!master || one('opening')) && !one('reports', 'settings')) {
    const saved = action('', 2, historyList);
    saved.setAttribute('aria-label', 'Saved records');
    saved.title = 'Saved records';
    head.append(saved);
  }
  function setup() {
    if (isSettings) return;

    let f = $('main>form');
    if (!f || $('#phoneSteps')) return;
    let steps = document.createElement('div');
    steps.id = 'phoneSteps';
    const items =
      master && !one('opening')
        ? [
            ['Entry', 'main form'],
            ['List', 'main>section'],
          ]
        : [
            ['Details', 'main form>section'],
            [cash ? 'Bills' : one('opening') ? 'Balance' : one('invoice') ? 'Challans' : 'Items', '#body'],
            ['Summary', '#summary'],
          ];
    items.forEach(([name, selector], i) => {
      let b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span>' + (i + 1) + '</span>' + name;
      b.dataset.target = selector;
      b.onclick = () => $(selector)?.scrollIntoView({ block: 'start' });
      steps.append(b);
    });
    f.before(steps);
    if (small.matches) {
      main.scrollTop = 0;
      markSection();
    }
  }
  function markSection() {
    if (!small.matches) return;
    const buttons = all('#phoneSteps button');
    let current = 0;
    for (let [i, b] of buttons.entries()) {
      const box = $(b.dataset.target);
      if (
        box &&
        box.getBoundingClientRect().top < main.getBoundingClientRect().top + main.clientHeight * 0.32
      )
        current = i;
    }
    if (main.scrollTop > 1 && main.scrollTop + main.clientHeight >= main.scrollHeight - 2)
      current = buttons.length - 1;
    buttons.forEach((b, i) => b.setAttribute('aria-current', current === i ? 'step' : 'false'));
  }
  main.addEventListener('scroll', markSection, { passive: true });
  listen(window, 'resize', markSection);
  function enhance(root) {
    root.querySelectorAll('label select').forEach(fitSelect);
    root.querySelectorAll('input[type=number]:not([inputmode])').forEach((x) => {
      if (x.id !== 'rounding') x.inputMode = x.step === '1' ? 'numeric' : 'decimal';
    });
    root.querySelectorAll('.scroll table:not([data-cards])').forEach((t) => {
      t.dataset.cards = 'yes';
      let headings = Array.from(t.rows[0].cells, (c) => c.innerText || c.textContent);
      Array.from(t.rows)
        .slice(1)
        .forEach((r) =>
          Array.from(r.cells).forEach((c, i) => {
            c.dataset.label = headings[i] || '';
          }),
        );
    });
  }
  function update() {
    setup();
    enhance(main);
    enhance(dlg);
  }
  function fitSelect(el) {
    if (el.dataset.lookup || !el.selectedOptions.length || !el.closest('label') || el.id === 'mobile') return;
    const parent = el.parentNode;
    parent.classList.add('phoneChoice');
    let display = parent.querySelector('.phoneValue');
    if (!display) {
      display = document.createElement('span');
      display.className = 'phoneValue';
      display.setAttribute('aria-hidden', 'true');
      parent.append(display);
    }
    let value = el.selectedOptions[0].text;
    if (value !== display.textContent) display.textContent = value;
  }
  main.addEventListener('change', (e) => {
    if (e.target.tagName === 'SELECT') fitSelect(e.target);
  });

  new MutationObserver(update).observe(main, { childList: true, subtree: true });
  new MutationObserver(() => enhance(dlg)).observe(dlg, { childList: true, subtree: true });
  update();
})();
