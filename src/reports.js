const types = [
  ['ledger', 'Ledger', 'See what each customer owes you and what you owe each supplier.'],
  ['bills', 'Billwise ledger', 'Sales bills, invoices against DC and supplier DC Out.'],
  ['sales', 'Sales register', 'Review sales bills and labour invoices raised against delivery challans.'],
  ['purchase', 'Purchase register', 'Review purchase bills received from suppliers.'],
  ['jobs', 'Job order material status', 'Track deliveries, scrap, unmachined material and returnable items by job order.'],
  ['supplier', 'Supplier DC status', 'Compare outward challans with quantities received from suppliers.'],
  ['orders', 'Sales order status', 'See deliveries and balances for each sales order.'],
];
const side = $('aside');
let data = d,
  mode = 0,
  model;
if (k === 'reports') {
  $('nav .on')?.classList.remove('on');
  $('nav a[href="/reports/"]').classList.add('on');
  side.innerHTML =
    '<h4>Reports</h4>' +
    types
      .map(([key, name], i) => '<a href="#' + key + '">' + icon([4, 6, 5, 5, 3, 2, 0][i]) + name + '</a>')
      .join('');
}
const byName = (a, b) => String(a).localeCompare(String(b), 'en-IN', { numeric: true, sensitivity: 'base' });
const sum = (rows, fn) => +rows.reduce((n, r) => n + Number(fn(r) || 0), 0).toFixed(4);
const unique = (a) => [...new Set(a.filter(Boolean))].sort(byName);
const group = (a, fn) => {
  const g = new Map();
  for (let r of a) {
    const key = fn(r);
    if (!g.has(key)) g.set(key, []);
    g.get(key).push(r);
  }
  return [...g];
};
const dateLabel = (s) => (s ? s.split('-').reverse().join('/') : '');
const signed = (v) => money(Math.abs(v)) + (v > 0 ? ' Dr' : v < 0 ? ' Cr' : '');
const isVendor = (r) => ['payment', 'purchase', 'incoming', 'out'].includes(r.k) || r.f.side?.includes('Cr');
const isBill = (r) => ['opening', 'sales', 'invoice', 'purchase', 'incoming'].includes(r.k);
const kind = (r) =>
  ({
    sales: 'Sales',
    invoice: 'LC',
    out: 'Supplier DC out',
    purchase: 'Purchase',
    opening: 'Opening billing',
    incoming: 'Supplier DC in',
    collection: 'Collection',
    payment: 'Payment',
  })[r.k] || r.title;
const docRef = (r) => [r.f.no, r.f.bill || r.f.dc || r.f.po].filter(Boolean).join(' · ');
const qLabel = (n, u) => Number(n.toFixed(6)) + ' ' + u;
function selectField(id, label, choices) {
  return field(id, label, '', choices);
}
function boot() {
  mode = Math.max(
    0,
    types.findIndex((t) => t[0] === location.hash.slice(1)),
  );
  const [, name, hint] = types[mode];
  document.title = name + ' · Universal Automation';
  all('aside a').forEach((a, i) => a.classList.toggle('on', i === mode));
  const ledger = mode < 2,
    reg = [2, 3].includes(mode),
    vendor = [3, 5].includes(mode),
    status = mode >= 4;
  const partyLabel = ledger ? 'Customer or supplier' : vendor ? 'Supplier' : 'Customer';
  let choices = unique(
    (ledger ? [...data.customers, ...data.suppliers] : vendor ? data.suppliers : data.customers)
      .map((x) => x[0])
      .concat(data.log.filter((r) => ledger || !!isVendor(r) === vendor).map((r) => r.f.who)),
  );
  main.innerHTML =
    '<div class="reportSelect">' +
    selectField(
      'reportType',
      'Choose report',
      types.map((t) => t[1]),
    ) +
    '</div>' +
    '<div class="refreshHeading"><h1>' + name + '</h1>' + refreshButton('refreshReport', 'Refresh report') + '</div>' +
    '<p>' +
    hint +
    '</p>' +
    '<section id=filters class="expanded">' +
    row('<h2>Filters</h2>' + btn('Clear filters', 'boot()', 'link')) +
    '<div class="reportFields ' +
    (ledger ? 'ledgerFields' : '') +
    '">' +
    field('from', 'From', '', 'date') +
    field('to', 'To', '', 'date') +
    (ledger
      ? '<div class="accountChoice"><input id=role type=hidden value="All"><span>Accounts</span><div role=group aria-label="Accounts">' +
        ['All', 'Customers', 'Suppliers']
          .map((t, i) => '<button type=button aria-pressed="' + !i + '">' + t + '</button>')
          .join('') +
        '</div></div>'
      : '<div class=partySearch><label>' +
        partyLabel +
        '<select id=partyFilter><option value="">All ' +
        (vendor ? 'suppliers' : 'customers') +
        '</option>' +
        options(choices) +
        '</select></label></div>') +
    (mode === 2 ? selectField('kind', 'Invoice type', ['Sales + LC', 'Sales', 'LC']) : '') +
    (reg
      ? selectField('view', 'Group by', ['Invoice', vendor ? 'Supplier' : 'Customer', 'Tax details'])
      : '') +
    (status || mode === 1 ? selectField('state', 'Status', ['All', 'Pending', 'Completed']) : '') +
    '</div><div id=orderPick></div><div id=contact></div></section>' +
    '<div id=metrics></div><section class=records><div class=reportTools><div class=findBox><svg viewBox="0 0 24 24" aria-hidden=true><circle cx=10 cy=10 r=6.5 /><path d="M15 15L21 21"/></svg><input type=search id=query aria-label="Search results" placeholder="Search results by name, number or item"><button type=button aria-label="Clear search" hidden>×</button></div><div class=row><button data-action="excel()">Export to Excel</button><button class=primary data-action="printReport()">Print preview</button></div></div><div id=result></div></section>';
  $('#refreshReport').onclick = () => refreshReport();
  for (let b of all('.accountChoice button'))
    b.onclick = () => {
      $('#role').value = b.textContent;
      for (let other of all('.accountChoice button')) other.setAttribute('aria-pressed', String(b === other));
      render();
    };
  $('#query').oninput = render;
  $('.reportTools .findBox button').onclick = () => {
    $('#query').value = '';
    render();
    $('#query').focus();
  };
  $('#reportType').selectedIndex = mode;
  $('#reportType').onchange = (e) => (location.hash = types[e.target.selectedIndex][0]);
  if (status) {
    let parents = data.log.filter((r) => r.k === ['jobs', 'out', 'orders'][mode - 4]);
    if (parents.length)
      $('#orderPick').innerHTML =
        '<details><summary>Choose specific ' +
        (mode === 5 ? 'outward DCs' : 'orders') +
        ' <span id=selectedCount></span></summary><div>' +
        parents
          .map(
            (r) =>
              '<label><input type=checkbox value="' +
              esc(r.id) +
              '">' +
              esc(docRef(r)) +
              ' · ' +
              esc(r.f.who) +
              ' · ' +
              dateLabel(r.f.date) +
              '</label>',
          )
          .join('') +
        '</div></details>';
  }
  if (!ledger) {
    attachPartyLookup($('#partyFilter'));
    $('#partyFilter').onchange = render;
  }
  $('#filters').oninput = render;
  render();
  main.scrollTop = 0;
}
function render() {
  const from = val('from'),
    to = val('to'),
    term = val('query').trim().toLowerCase(),
    person = val('partyFilter').trim().toLowerCase();
  const exact = [...data.customers, ...data.suppliers].filter((p) => p[0].toLowerCase() === person);
  $('#contact').innerHTML = exact
    .map((p) => '<div class=hint>' + [p[0], p[1], p[2], p[3]].filter(Boolean).map(esc).join(' · ') + '</div>')
    .join('');
  $('.reportTools .findBox button').hidden = !val('query');
  if (from && to && from > to) {
    $('#metrics').innerHTML = '';
    all('.reportTools .row button').forEach((b) => (b.disabled = true));
    $('#result').innerHTML = '<section>Choose an end date on or after the start date.</section>';
    return;
  }
  const matches = (t) => term.split(/\s+/).every((v) => t.toLowerCase().includes(v));
  const partyOK = (r) =>
    (exact.length ? r.f.who.toLowerCase() === person : r.f.who.toLowerCase().includes(person)) &&
    (!['Customers', 'Suppliers'].includes(val('role')) || !!isVendor(r) === (val('role') === 'Suppliers'));
  const eligible = (r) => (!from || r.f.date >= from) && (!to || r.f.date <= to);
  const search = (r) =>
    matches(
      [
        docRef(r),
        r.f.who,
        r.f.ref,
        r.f.order,
        kind(r),
        ...r.picked.flatMap((x) => [x.item, x.ref, x.process, x.job, x.customerOrder, x.customerRef]),
      ].join(' '),
    );
  const status = (left) =>
    val('state') === 'All' || (val('state') === 'Pending' ? left > 0.00001 : left <= 0.00001);
  const allRecords = data.log
    .slice()
    .reverse()
    .filter((r) => !to || r.f.date <= to);
  const records = allRecords.filter((r) => partyOK(r) && eligible(r));
  const detailed = true;
  const rows = [],
    stats = [],
    headers = [];
  const head = (...a) => headers.push(...a);
  const add = (cells, style = '') => rows.push({ cells, style });
  const stat = (name, v) => stats.push([name, v]);
  const movement = new Map();
  for (let r of allRecords)
    for (let x of r.picked)
      if (x.key) {
        if (!movement.has(x.key)) movement.set(x.key, []);
        movement.get(x.key).push({ r, x });
      }
  const sources = group(data.sources, (x) => x.originId);
  const sourceMap = new Map(sources);
  const moves = (x) => (movement.get(x.key) || []).slice().sort((a, b) => byName(a.r.f.date, b.r.f.date));
  const subtotal = (label, n) => add([label, ...Array(headers.length - 2).fill(''), n], 'subtotal');
  const str = (r) => r.f.who + ' · ' + (isVendor(r) ? 'Supplier' : 'Customer');
  if (mode === 0) {
    head('Account', 'Date', 'Document', 'Type', 'Debit', 'Credit', 'Balance');
    const ac = allRecords.filter((r) => partyOK(r) && (isBill(r) || ['collection', 'payment'].includes(r.k)));
    const amounts = (r) =>
      ['collection', 'payment'].includes(r.k)
        ? (r.k === 'payment' ? 1 : -1) * r.total
        : (isVendor(r) ? -1 : 1) * r.total;
    let dr = 0,
      cr = 0;
    for (let [who, list] of group(ac, str).sort(([a], [b]) => byName(a, b))) {
      list.sort((a, b) => byName(a.f.date, b.f.date));
      let bal = sum(
          list.filter((r) => !eligible(r)),
          amounts,
        ),
        open = bal;
      let entries = list.filter(eligible);
      if (!entries.some(search) && (!open || !matches(who))) continue;
      if (detailed && open) add([who, '', 'Brought forward', 'Opening', '', '', signed(open)]);
      for (let r of entries) {
        let n = amounts(r);
        bal = +(bal + n).toFixed(2);
        if (detailed && search(r))
          add([who, dateLabel(r.f.date), docRef(r), kind(r), n >= 0 ? n : '', n < 0 ? -n : '', signed(bal)]);
      }
      const shown = entries.filter(search);
      add(
        [
          who,
          '',
          detailed ? 'Closing' : '',
          open ? 'Opens ' + signed(open) : '',
          sum(shown, (r) => Math.max(0, amounts(r))),
          sum(shown, (r) => Math.max(0, -amounts(r))),
          signed(bal),
        ],
        'subtotal',
      );
      if (isVendor(list[0])) cr += Math.max(0, -bal);
      else dr += Math.max(0, bal);
    }
    if (val('role') === 'Customers') stat('Customers owe us', money(dr));
    if (val('role') === 'Suppliers') stat('We owe suppliers', money(cr));
  } else if (mode === 1) {
    const role = val('role');
    head(
      'Account',
      'Document',
      'Date',
      'Type',
      ...(role === 'Customers'
        ? ['Bill value']
        : role === 'Suppliers'
          ? ['Material value', 'Labour charged']
          : ['Material value', 'Invoice / labour charge']),
      'Settled amount',
      'Pending amount',
    );
    const settled = (id, type) =>
      sum((sourceMap.get(id) || []).flatMap(moves), (m) => (m.r.k === type ? m.x.q : 0));
    // Payments reference receipts. Split a shared receipt by line value, rounding cumulative shares to paise.
    const paidByLine = new Map();
    for (const receipt of allRecords.filter((r) => r.k === 'incoming')) {
      const paid = Math.round(settled(receipt.id, 'payment') * 100);
      const value = sum(receipt.picked, (x) => x.q * x.r);
      if (!paid || !value) continue;
      let running = 0,
        allocated = 0;
      for (const line of receipt.picked) {
        running += line.q * line.r;
        const share = Math.round((paid * running) / value);
        paidByLine.set(line.key, (paidByLine.get(line.key) || 0) + share - allocated);
        allocated = share;
      }
    }
    let owed = 0;
    for (const r of records.filter((r) => ['sales', 'invoice', 'out'].includes(r.k) && search(r))) {
      const paid =
        r.k === 'out'
          ? sum(sourceMap.get(r.id) || [], (x) => paidByLine.get(x.key)) / 100
          : settled(r.id, 'collection');
      const supplierOut = r.k === 'out';
      const receipts = supplierOut
        ? (sourceMap.get(r.id) || []).flatMap(moves).filter((m) => m.r.k === 'incoming')
        : [];
      const charge = supplierOut ? +sum(receipts, (m) => m.x.q * m.x.r).toFixed(2) : r.total;
      const left = +(charge - paid).toFixed(2);
      const awaiting = supplierOut && !receipts.length;
      if (awaiting ? val('state') !== 'All' : !status(left)) continue;
      owed += left;
      add([
        str(r),
        r.f.no,
        dateLabel(r.f.date),
        supplierOut ? 'Supplier DC Out' : r.k === 'sales' ? 'Sales bill' : 'Invoice against DC',
        ...(role === 'Customers' ? [] : [supplierOut ? r.total : '—']),
        awaiting ? 'Awaiting DC In' : charge,
        awaiting ? '—' : paid,
        awaiting ? '—' : left,
      ]);
    }
    if (role === 'Suppliers') stat('Labour due to suppliers', money(owed));
    if (role === 'Customers') stat('Customers owe us', money(owed));
  } else if (mode === 2 || mode === 3) {
    let invoices = records.filter(
      (r) =>
        (mode === 3
          ? r.k === 'purchase'
          : ['sales', 'invoice'].includes(r.k) &&
            (!['Sales', 'LC'].includes(val('kind')) || kind(r) === val('kind'))) && search(r),
    );
    const taxView = val('view') === 'Tax details',
      byParty = ['Supplier', 'Customer'].includes(val('view'));
    head('Date', mode === 3 ? 'Purchase / bill' : 'Invoice', mode === 3 ? 'Supplier' : 'Customer', 'Type');
    const showDiscount = mode === 3 || invoices.some(r => r.tax?.discount || r.discount);
    if (taxView) head('GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', ...(showDiscount ? ['Discount'] : []), 'Round off');
    head('Net value');
    const taxRows = (r) => {
      if (!r.tax) return [r.person?.[2] || '—', r.sub, '', '', '', ...(showDiscount ? [r.discount || 0] : []), ''];
      return [
        r.person?.[2] || '—',
        r.tax.taxable,
        ...r.tax.amounts,
        ...(showDiscount ? [r.tax.discount ?? r.discount ?? 0] : []),
        r.tax.round,
      ];
    };
    const invoiceRow = (r) =>
      add([dateLabel(r.f.date), docRef(r), r.f.who, kind(r), ...(taxView ? taxRows(r) : []), r.total]);
    const sortNo = (a, b) => byName(a.fy, b.fy) || byName(a.f.no, b.f.no);
    if (byParty)
      for (let [name, list] of group(invoices, (r) => r.f.who).sort(([a], [b]) => byName(a, b))) {
        list.sort(sortNo).forEach(invoiceRow);
        subtotal(
          name + ' subtotal',
          sum(list, (r) => r.total),
        );
      }
    else (taxView ? invoices : invoices.sort(sortNo)).forEach(invoiceRow);
    const total = sum(invoices, (r) => r.total);
    if (invoices.length)
      add(
        [
          'Total',
          '',
          '',
          '',
          ...(taxView ? ['', ...(showDiscount ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]).map((i) => sum(invoices, (r) => taxRows(r)[i]))] : []),
          total,
        ],
        'grand',
      );
    stat('Invoices', invoices.length);
    stat('Total GST', money(sum(invoices, (r) => sum(r.tax?.amounts || [], Number))));
    stat('Net value', money(total));
  } else {
    const chosen = all('#orderPick input:checked').map((x) => x.value);
    if ($('#selectedCount'))
      $('#selectedCount').textContent = chosen.length ? '· ' + chosen.length + ' selected' : '· All';
    const type = ['jobs', 'out', 'orders'][mode - 4];
    head(
      mode === 5 ? 'Supplier' : type === 'jobs' ? 'Material / movement' : 'Customer',
      type === 'jobs' ? 'Details / DC' : 'Order / reference',
      'Item',
      type === 'jobs' ? 'Received / due' : 'Ordered',
      mode === 5 ? 'Received' : mode === 6 ? 'Delivered' : 'Returned',
      'Pending',
      'Status',
    );
    let count = 0,
      pending = 0,
      docs = new Set();
    for (let r of records.filter((r) => r.k === type && (!chosen.length || chosen.includes(r.id)))) {
      const jobReport = type === 'jobs';
      const jobSources = sourceMap.get(r.id) || [];
      // Group by immutable JO id; database source order can vary after edits.
      const ordered = jobReport ? [...jobSources].sort((a,b)=>(a.jobLine ?? 0)-(b.jobLine ?? 0)) : jobSources;
      const details = [], deliveries = [], scraps = [], unused = [], returns = [];
      const outputs = new Map(ordered.filter(x=>x.k==='delivery').map(x=>[x.jobLine ?? 0,x]));
      const identity = [docRef(r), r.f.who, 'Order '+r.f.order,
        r.f.ref && r.f.ref !== r.f.order && 'Ref. '+r.f.ref, dateLabel(r.f.date)].filter(Boolean);
      for (let x of ordered) {
        if (x.k === 'returns' && !x.ref.endsWith('Scrap') && !x.unmachined && !x.returnable) continue;
        const line = r.picked[x.jobLine ?? 0];
        const output = outputs.get(x.jobLine ?? 0);
        const delivered = output ? sum(moves(output), m => m.x.q) : 0;
        const mass = output && materialBalance(line, delivered);
        const closed = x.k === 'delivery' && r.closed;
        const scrap = x.k === 'returns' && !x.unmachined && !x.returnable;
        const capacity = scrap ? mass?.scrap ?? 0 : x.q;
        const actions = moves(x),
          used = sum(actions, (m) => m.x.q),
          left = closed ? 0 : Math.max(0, +(capacity - used).toFixed(6));
        if (
          !status(left) ||
          !matches(
            [r.f.who, docRef(r), r.f.order, r.f.ref, x.item, x.ref, x.process, jobReport ? line?.item : '', jobReport ? line?.finished : '', ...actions.map((m) => docRef(m.r))].join(
              ' ',
            ),
          )
        )
          continue;
        count++;
        docs.add(r.id);
        if (left > 0) pending++;
        const category = x.returnable ? 'Returnable' : x.unmachined ? 'Unmachined material' :
          scrap ? 'Scrap' : jobReport ? 'Finished' : '';
        const label = [category, scrap ? line.finished : x.item, x.process].filter(Boolean).join(' · ');
        const ref = !jobReport ? [docRef(r),r.f.order && r.f.order !== r.f.no ? r.f.order : '',r.f.ref,
          dateLabel(r.f.date)].filter(Boolean).join(' · ') :
          scrap ? qLabel(delivered,'Nos')+' × '+line.scrap+' kg' :
          x.returnable ? 'Return unchanged' : x.unmachined ? 'After closing' :
          'Received '+receivedText(line)+' · Raw used '+rawText(line,mass.raw)+' · '+
          (closed ? 'Unmachined ' : 'Raw left ')+rawText(line,mass.remaining);
        const cells = [jobReport ? (x.returnable ? 'Returnable item' : scrap ? 'Scrap generated' :
          x.unmachined ? 'Unmachined' : line.item) : r.f.who, ref, label,
          qLabel(capacity,x.u), qLabel(used,x.u), qLabel(left,x.u),
          closed ? 'Closed' + (mass.pieces ? ' · ' + mass.pieces + ' short' : '') :
            left > 0 ? 'Pending' : scrap && !r.closed ? 'Up to date' : 'Completed'];
        if (jobReport) (scrap ? scraps : x.unmachined ? unused : details).push(cells);
        else add(cells);
        if (detailed) for (const m of actions) {
          const row = ['↳ ' + kind(m.r), docRef(m.r), dateLabel(m.r.f.date)+(jobReport ? ' · '+x.item : ''),
            '',qLabel(m.x.q,x.u),'',m.r.k !== 'delivery' && m.x.kg ? m.x.kg+' kg' : ''];
          if (jobReport) (x.k==='delivery' ? deliveries : returns).push({row, date:m.r.f.date, no:m.r.f.no});
          else add(row,'detail');
        }
      }
      if (jobReport && (details.length || scraps.length || unused.length)) {
        const list = entries => entries.sort((a,b)=>byName(a.date,b.date)||byName(a.no,b.no))
          .forEach(entry=>add(entry.row,'detail'));
        add([...identity, ...Array(headers.length-identity.length).fill('')], 'jobHeading');
        details.forEach(row=>add(row));
        list(deliveries);
        scraps.forEach(row=>add(row));
        unused.forEach(row=>add(row));
        list(returns);
      }
    }
    stat(type === 'out' ? 'Outward DCs' : 'Orders', docs.size);
    stat('Pending lines', pending);
    stat('Completed lines', count - pending);
  }
  const caption = [
    val('partyFilter') ||
      (mode < 2
        ? val('role') === 'All'
          ? 'All accounts'
          : val('role')
        : [3, 5].includes(mode)
          ? 'All suppliers'
          : 'All customers'),
    from || to ? (dateLabel(from) || 'Start') + ' – ' + (dateLabel(to) || 'Today') : 'All dates',
    val('kind'),
    val('view'),
    val('state'),
    all('#orderPick input:checked').length ? all('#orderPick input:checked').length + ' selected' : '',
    term,
  ]
    .filter(Boolean)
    .join(' · ');
  model = { headers, rows, caption, stats, name: types[mode][1] };
  paint();
}
function reportTable(rows, screen = false) {
  const { headers } = model;
  const amountColumn = (i) => screen && mode <= 3 && i >= 4 && headers[i] !== 'GSTIN';
  function cell(value, i) {
    if (typeof value === 'number') return money(value);
    const text = esc(value);
    if (screen && headers[i] === 'Account') {
      return '<span>' + text.replace(/ · (Customer|Supplier)$/, '<small class="accountRole">$1</small>') + '</span>';
    }
    return text;
  }
  return (
    '<table class=register><thead><tr>' +
    headers.map((h, i) => (amountColumn(i) ? '<th class="numeric">' : '<th>') + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        ({ cells, style }) => style === 'jobHeading'
          ? '<tr class="jobHeading"><td colspan="'+headers.length+'"><strong>'+esc(cells[0])+'</strong> '+esc(cells.slice(1).filter(Boolean).join(' · '))+'</td></tr>'
          : '<tr class="' +
          style +
          '">' +
          cells
            .map(
              (v, i) =>
                '<td data-title="' +
                esc(headers[i]) +
                '" class="' +
                (typeof v === 'number' || amountColumn(i) ? 'numeric' : '') +
                '">' +
                cell(v, i) +
                '</td>',
            )
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}
function paint() {
  const { stats, rows } = model;
  all('.reportTools .row button').forEach((b) => (b.disabled = !rows.length));
  $('#metrics').innerHTML = !stats.length
    ? ''
    : '<div class=figures>' +
      stats
        .map(([label, value]) => '<div><small>' + label + '</small><strong>' + value + '</strong></div>')
        .join('') +
      '</div>';
  $('#result').innerHTML =
    '<p>' +
    esc(model.caption) +
    '</p>' +
    (mode === 0
      ? '<p>Balances include all entries through the end date.</p>'
      : mode === 1
        ? '<p>Customer balances use invoice amounts. Supplier balances use labour charged on DC In. Material value is shown for reference only.</p>'
        : mode >= 4
          ? '<p>Dates select original documents. Balances include movements through the end date.</p>'
          : '') +
    (rows.length
      ? '<div class=registerWrap>' + reportTable(rows, true) + '</div>'
      : '<div class=empty><b>No matching records</b><p>Clear the filters or enter a transaction.</p></div>') +
    '</section>';
}
function printTable(chunk) {
  if (model.headers.length <= 8) return reportTable(chunk);
  return (
    '<table class="register taxPrint"><thead><tr>' +
    model.headers
      .slice(5)
      .map((h) => '<th>' + esc(h) + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    chunk
      .map(({ cells, style }) => {
        const heading = style === 'grand' ? 'Total' : cells.slice(0, 5).map(esc).join(' · ');
        return (
          '<tr class="identity"><td colspan=7>' +
          heading +
          '</td></tr><tr class="' +
          style +
          '">' +
          cells
            .slice(5)
            .map((v) => '<td class=numeric>' + (typeof v === 'number' ? money(v) : esc(v)) + '</td>')
            .join('') +
          '</tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}
function printReport() {
  const { rows, caption, name, stats } = model;
  const wide = model.headers.length > 8;
  const chunks = [];
  let page = [],
    space = 0;
  for (let r of rows) {
    const cost = r.style === 'jobHeading' ? 1.6 : wide ? 2.7 : Math.max(1.1, ...r.cells.map((v) => Math.ceil(String(v).length / 20)));
    if (page.length && space + cost + (r.style === 'jobHeading' ? 5 : 0) > 21) {
      chunks.push(page);
      page = [];
      space = 0;
    }
    page.push(r);
    space += cost;
  }
  chunks.push(page);
  const header =
    '<div class=reportLetter><b>UNIVERSAL AUTOMATION</b><h2>' +
    esc(name) +
    '</h2><p>' +
    esc(caption) +
    '</p></div>';
  const statsText = stats.map((a) => a.join('  ')).join('   ·   ');
  let pages = chunks
    .map(
      (chunk, i) =>
        '<div class="sheet reportSheet">' +
        header +
        printTable(chunk) +
        '<footer>' +
        esc(statsText) +
        '<span>Page ' +
        (i + 1) +
        ' / ' +
        chunks.length +
        '</span></footer></div>',
    )
    .join('');
  show(
    '<div class="row controls"><b>' +
      name +
      ' · A4</b><div class=exportActions><button class=primary disabled>Share PDF</button><button disabled>Download PDF</button><button data-action="print">Print</button><button>Zoom in</button></div><small role=status>Preparing PDF…</small></div>' +
      pages,
  );
  dlg.classList.add('printing');
  dlg.onclose = () => dlg.classList.remove('printing', 'magnify');
  preparePDF(name.replaceAll(' ', '-') + '-' + today);
}
async function excel() {
  const { name, caption, headers, stats, rows } = model;
  if (!window.JSZip) await loadScript('vendor/jszip.min');
  const zip = new JSZip(),
    ns = 'http://schemas.openxmlformats.org/',
    office = ns + 'officeDocument/2006/relationships',
    sheet = ns + 'spreadsheetml/2006/main';
  const xml = (s) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s;
  const rel = (path, entries) =>
    zip.file(
      path,
      xml(
        '<Relationships xmlns="' +
          ns +
          'package/2006/relationships">' +
          entries
            .map(
              ([type, target], i) =>
                '<Relationship Id="rId' +
                (i + 1) +
                '" Type="' +
                office +
                '/' +
                type +
                '" Target="' +
                target +
                '"/>',
            )
            .join('') +
          '</Relationships>',
      ),
    );
  zip.file(
    '[Content_Types].xml',
    xml(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        [
          ['workbook', 'sheet.main'],
          ['worksheets/sheet1', 'worksheet'],
          ['styles', 'styles'],
        ]
          .map(
            ([path, t]) =>
              '<Override PartName="/xl/' +
              path +
              '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' +
              t +
              '+xml"/>',
          )
          .join('') +
        '</Types>',
    ),
  );
  rel('_rels/.rels', [['officeDocument', 'xl/workbook.xml']]);
  rel('xl/_rels/workbook.xml.rels', [
    ['worksheet', 'worksheets/sheet1.xml'],
    ['styles', 'styles.xml'],
  ]);
  zip.file(
    'xl/workbook.xml',
    xml(
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        office +
        '"><sheets><sheet name="' +
        esc(name) +
        '" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
  );
  zip.file(
    'xl/styles.xml',
    xml(
      '<styleSheet xmlns="' +
        sheet +
        '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF006958"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">' +
        [0, 1, 2, 3]
          .map(
            (n) =>
              '<xf xfId="0" numFmtId="' +
              (n > 1 ? 4 : 0) +
              '" fontId="' +
              (n % 2) +
              '" fillId="0" borderId="0" applyNumberFormat="1"/>',
          )
          .join('') +
        '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    ),
  );
  const lines = [
    { cells: ['Universal Automation · ' + name], style: 'title' },
    { cells: [caption] },
    { cells: [stats.map((a) => a.join(' ')).join(' · ')] },
    { cells: headers, style: 'title' },
    ...rows,
  ];
  let cols = headers
    .map(
      (h, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        Math.min(
          64,
          rows.reduce((m, r) => Math.max(m, String(r.cells[i]).length + 4), Math.max(18, h.length + 3)),
        ) +
        '" customWidth="1"/>',
    )
    .join('');
  let body = lines
    .map(
      ({ cells, style }, i) =>
        '<row r="' +
        (i + 1) +
        '" ht="21" customHeight="1">' +
        cells
          .map((v, j) => {
            let number = typeof v === 'number',
              format = (number ? 2 : 0) + (style && style !== 'detail' ? 1 : 0);
            return (
              '<c r="' +
              String.fromCharCode(65 + j) +
              (i + 1) +
              '" s="' +
              format +
              '" ' +
              (number ? 't="n"><v>' + v + '</v>' : 't="inlineStr"><is><t>' + esc(v) + '</t></is>') +
              '</c>'
            );
          })
          .join('') +
        '</row>',
    )
    .join('');
  zip.file(
    'xl/worksheets/sheet1.xml',
    xml(
      '<worksheet xmlns="' +
        sheet +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" state="frozen"/></sheetView></sheetViews><cols>' +
        cols +
        '</cols><sheetData>' +
        body +
        '</sheetData><pageSetup paperSize="9" orientation="landscape"/></worksheet>',
    ),
  );
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  let a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name + ' ' + today + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
if (k === 'reports') {
  listen(window, 'hashchange', boot);
  boot();
  const filter = history.state?.dashboard;
  if (filter) {
    if (filter.role) all('.accountChoice button').find(b => b.textContent === filter.role)?.click();
    if (filter.pending && $('#state')) $('#state').value = 'Pending';
    if (filter.month) {
      const [year, month] = filter.month.split('-').map(Number);
      $('#from').value = filter.month + '-01';
      $('#to').value = filter.month + '-' + new Date(year, month, 0).getDate();
    }
    render();
  }
}

async function refreshReport(update) {
  const button = $('#refreshReport');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const latest = update || await fetchLatestWorkspace();
    if (!latest || !button.isConnected) return;
    const fields = ['from','to','query','role','partyFilter','kind','view','state'];
    const filters = new Map(fields.filter(id => $('#' + id)).map(id => [id, val(id)]));
    const selected = new Set(all('#orderPick input:checked').map(el => el.value));
    const expanded = $('#orderPick details')?.open;
    const scroll = main.scrollTop;
    data = d = latest.data;
    revision = latest.revision;
    boot();
    for (const [id, v] of filters) $('#' + id).value = v;
    for (const b of all('.accountChoice button')) b.setAttribute('aria-pressed', b.textContent === val('role'));
    if ($('#find-partyFilter')) $('#find-partyFilter').value = val('partyFilter');
    for (const el of all('#orderPick input')) el.checked = selected.has(el.value);
    if ($('#orderPick details')) $('#orderPick details').open = expanded;
    render();
    main.scrollTop = scroll;
    const done = $('#refreshReport span');
    done.textContent = 'Updated';
    setTimeout(() => { done.textContent = 'Refresh'; }, 2000);
  } catch {
    warnEntry('Could not refresh the report. Check your connection and try again.');
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}
