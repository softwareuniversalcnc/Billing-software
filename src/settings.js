const sections = [
  ['company', 'Company details'],
  ['bank', 'Bank details'],
];
function settingsIndex() {
  return location.hash === '#bank' ? 1 : 0;
}
if (k === 'settings') {
  const fields = ['Address', 'Phone', 'Email', 'GSTIN', 'Bank name', 'Branch', 'Account number', 'IFSC'];
  const sidebar = $('aside');
  sidebar.innerHTML =
    '<h4>Settings</h4>' +
    sections.map(([key, name], i) => '<a href="#' + key + '">' + icon(i ? 4 : 1) + name + '</a>').join('');
  const controls = fields.map((label, i) =>
    field('co' + i, label, d.co?.[i] || '', i === 1 ? 'tel' : i === 2 ? 'email' : 'text'),
  );
  main.innerHTML =
    '<div class="settingSwitch">' +
    field(
      'settingsType',
      'Settings',
      '',
      sections.map((a) => a[1]),
    ) +
    '</div><p class="dbStatus">✓ Turso connected · Records loaded at ' +
    new Date(window.lastRead).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) +
    '</p><form id=profile>' +
    sections
      .map(
        ([key, name], i) =>
          '<section><h2>' +
          name +
          '</h2><p>' +
          (i
            ? 'Bank information printed on sales and labour invoices.'
            : 'Universal Automation · Contact and tax information for new documents.') +
          '</p>' +
          grid(controls.slice(i * 4, i * 4 + 4).join('')) +
          '</section>',
      )
      .join('') +
    '<footer class=row><span role=status></span><button class=primary>Save changes</button></footer></form>';
  const profile = $('#profile');
  function changePanel() {
    const i = settingsIndex();
    all('#profile section').forEach((el, j) => (el.hidden = i !== j));
    all('aside a').forEach((el, j) => el.classList.toggle('on', i === j));
    $('#settingsType').selectedIndex = i;
    document.title = sections[i][1] + ' · Settings';
    main.scrollTop = 0;
  }
  $('#settingsType').onchange = (e) => (location.hash = sections[e.target.selectedIndex][0]);
  listen(window, 'hashchange', changePanel);
  profile.oninput = () => ($('#profile span').textContent = 'Unsaved changes');
  profile.addEventListener(
    'invalid',
    (e) => {
      if (e.target.closest('section').hidden) {
        location.hash = 'company';
        changePanel();
      }
    },
    true,
  );
  profile.onsubmit = async (e) => {
    e.preventDefault();
    d.co = fields.map((_, i) => val('co' + i).trim());
    if (!(await persist())) return;
    $('#profile span').textContent = '✓ Settings saved';
  };
  changePanel();
}
