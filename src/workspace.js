const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  main = $('main'),
  dlg = $('dialog'),
  P = pages.map((x) => x.split('|')),
  idx = P.findIndex((x) => x[0] == k),
  master = idx < 5,
  title = P[idx][1],
  today = new Date().toLocaleDateString('sv-SE'),
  money = (n) =>
    '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  esc = (x) =>
    String(x ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('"', '&quot;'),
  one = (...a) => a.includes(k);
d.items.forEach((m, i) => (m[6] ??= 101 + i));
d.nextItem ??= Math.max(100, ...d.items.map((m) => m[6])) + 1;
const icon = (n) =>
  '<svg viewBox="0 0 24 24"><path d="' +
  ([
    'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10',
    'M4 21v-3q0-5 8-5t8 5v3M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    'M2 6h13v12H2zM15 10h4l3 4v4h-7M8 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M21 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    'M3 6h18M3 12h18M3 18h18M7 4v4M16 10v4M9 16v4',
    'M3 5h18v14H3zM3 9h18M15 14h3',
    'M5 2h10l4 4v16H5zM9 10h6M9 14h6M9 18h4',
    'M4 3h16v18l-4-2-4 2-4-2-4 2zM8 8h8M8 12h6',
    'M4 5h16M4 12h16M4 19h16',
    'M5 12h14M12 5v14',
  ][n] || '') +
  '"/></svg>';
function go(key) {
  navigateTo(route(key));
}
function link(j, t = P[j][1]) {
  return '<a href="' + route(P[j][0]) + '" class="' + (j == idx ? 'on' : '') + '">' + t + '</a>';
}
$('header').innerHTML =
  '<div class=logo><b>UA</b>Universal Automation</div><nav>' +
  [6, 0]
    .map((j, i) =>
      link(j, icon(i ? 0 : 6) + (i ? 'Masters' : 'Transactions')).replace(
        /class=".*?"/,
        'class="' + (!!i == master ? 'on' : '') + '"',
      ),
    )
    .join('') +
  '</nav><small><button type="button" data-action="logout">Sign out</button></small>';
$('nav').insertAdjacentHTML('afterbegin', '<a href="/dashboard/"><svg viewBox="0 0 24 24"><path d="M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"/></svg>Dashboard</a>');
$('nav').insertAdjacentHTML('beforeend', '<a href="/reports/">' + icon(5) + 'Reports</a>');
$('nav').insertAdjacentHTML('beforeend', '<a href="/settings/">' + icon(3) + 'Settings</a>');
if (k === 'settings') {
  $('nav .on')?.classList.remove('on');
  $('nav a:last-child').classList.add('on');
}
const menu = P.map(([key, t, g], j) => ({ key, t, g, j })).filter(
  (o) => o.j < 5 == master && !['reports', 'settings', 'home'].includes(o.key),
);
$('aside').innerHTML = menu
  .map(
    ({ t, g, j }) =>
      (g ? '<h4>' + g + '</h4>' : '') +
      link(j, icon([0, 1, 2, 3, 4, 5, 6, 3, 0, 2, 6, 2, 2, 5, 4, 4, 0][j]) + t),
  )
  .join('');
document.title = title + ' · Universal Automation';
const options = (a, v) =>
    a.map((x) => '<option ' + (v == x ? 'selected' : '') + '>' + esc(x) + '</option>').join(''),
  field = (id, label, v = '', a = '', extra = '') =>
    '<label>' +
    label +
    (Array.isArray(a)
      ? '<select id="' + id + '" ' + extra + '>' + options(a, v) + '</select>'
      : '<input id="' +
        id +
        '" value="' +
        esc(v) +
        '" type="' +
        (a || 'text') +
        '" ' +
        (a == 'number' ? 'min="0" step="any" required ' : '') +
        extra +
        '>') +
    '</label>',
  num = (id, t, v) => field(id, t, v, 'number'),
  grid = (s) => '<div class=grid>' + s + '</div>',
  row = (s) => '<div class=row>' + s + '</div>',
  btn = (t, fn, c = '') =>
    '<button type=button class="' + c + '" data-action="' + fn + '">' + t + '</button>',
  card = (n, t, s) => '<section><h2><i>' + n + '</i>' + t + '</h2>' + s + '</section>',
  table = (heads, rows) =>
    '<div class=scroll><table><tr>' +
    heads
      .split('|')
      .map((x) => '<th>' + x + '</th>')
      .join('') +
    '</tr>' +
    rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
    '</table></div>',
  val = (id) => $('#' + id)?.value || '',
  N = (id) => +val(id),
  names = (a) => d[a].map((r) => r[0]),
  show = (s) => {
    dlg.innerHTML = row('<h2>' + title + '</h2>' + btn('Close', 'dlg.close()')) + s;
    dlg.showModal();
  };
const topbar =
  '<select aria-label="Page" id=mobile >' +
  menu
    .map((o) => '<option value="' + o.key + '" ' + (o.j == idx ? 'selected' : '') + '>' + o.t + '</option>')
    .join('') +
  '</select><br hidden>' +
  row(
    '<h1>' +
      title +
      '</h1>' +
      (!master || one('opening') ? btn(icon(7) + ' Saved records', 'historyList()') : ''),
  ) +
  '<p>' +
  P[idx][3] +
  '</p>';
const itemCategories = ['Sales item', 'Labour charge', 'Consumable', 'Returnable items'];
let edit = -1;
function masters(i = -1) {
  window.clearEntryDraft?.();
  edit = i;
  let r = d[k][i] || [],
    labels = one('items')
      ? ['Item name', 'Category', 'Unit', 'Labour / item HSN', 'Material HSN', 'Price per unit (₹)']
      : one('process')
        ? ['Process name']
        : ['Business name', 'Address & area', 'GST number', 'Phone', 'Email', 'Vendor code'];
  main.innerHTML =
    topbar +
    '<form>' +
    card(
      1,
      (i < 0 ? 'Add ' : 'Edit ') +
        { items: 'item', process: 'process', suppliers: 'supplier', customers: 'customer' }[k],
      grid(
        labels
          .map((l, j) =>
            field(
              'f' + j,
              l,
              r[j] ?? '',
              one('items')
                ? [
                    '',
                    itemCategories,
                    ['Nos', 'Kg', 'Litre', 'Metre', 'Set'],
                    '',
                    '',
                    'number',
                  ][j]
                : '',
              j ? '' : 'required',
            ),
          )
          .join(''),
      ) +
        '<footer>' +
        row(
          (one('items')
            ? '<small>System code　IT-' + (i < 0 ? d.nextItem : r[6]) + '</small>'
            : '<span></span>') +
            row(
              btn('Clear', 'masters()') +
                '<button class=primary>' +
                (i < 0 ? 'Save' : 'Update') +
                '</button>',
            ),
        ) +
        '</footer>',
    ) +
    '</form><section>' +
    row('<h2>' + title + ' (' + d[k].length + ')</h2>') +
    table(
      (one('items') ? 'Code|' : '') + labels.slice(0, 3).join('|') + (one('items') ? '|Price' : '') + '|',
      d[k].map((x, j) => [
        ...(one('items') ? ['IT-' + x[6]] : []),
        ...x.slice(0, 3).map(esc),
        ...(one('items') ? [money(x[5])] : []),
        row(
          btn('Edit', 'masters(' + j + ')', 'link') + btn('Delete', 'removeMaster(' + j + ')', 'danger link'),
        ),
      ]),
    ) +
    '</section>';
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    let name = val('f0').trim();
    if (!name || d[k].some((v, j) => j !== i && v[0].toLowerCase() === name.toLowerCase()))
      return alert('Please use a unique name.');
    $('#f0').value = name;
    if (i >= 0 && one('items') && (r[1] === 'Returnable items') !== (val('f1') === 'Returnable items') &&
        d.log.some(doc => doc.picked.some(line => line.item === r[0] || line.finished === r[0])))
      return alert('Keep the original category for recorded items. Add a new item instead.');
    if (i >= 0 && one('items') && d.sources.some((x) => x.item == r[0]) && name !== r[0])
      return alert('This item is linked to saved records. Keep its name unchanged.');
    if (i >= 0 && one('customers', 'suppliers'))
      for (let x of d.sources)
        if (x.party === d[k][i][0] && name !== x.party)
          return alert('This name is linked to saved entries. Keep the name unchanged.');
    let values = labels.map((_, j) => val('f' + j));
    if (one('items')) values.push(i < 0 ? d.nextItem++ : r[6]);
    d[k][i < 0 ? d[k].length : i] = values;
    if (!(await persist())) return;
    masters();
  };
  if (one('items')) {
    $('#f1').onchange = () => {
      const counted = val('f1') === 'Returnable items';
      if (counted) {
        $('#f2').value = 'Nos';
        $('#f2').dispatchEvent(new Event('change',{bubbles:true}));
      }
      $('#f2').disabled = counted;
      const price = $('#f5');
      price.closest('label').firstChild.textContent = counted ? 'Price per piece (₹)' : 'Price per unit (₹)';
      price.required = counted;
      price.min = counted ? '0.01' : '0';
      price.step = counted ? '0.01' : 'any';
    };
    $('#f1').onchange();
  }
  if (i >= 0) $('#f0').focus();
}
async function removeMaster(i) {
  if (d.sources.some((x) => x.party === d[k][i][0] || x.item === d[k][i][0]))
    return alert('This record is linked to saved entries.');
  if (confirm('Delete ' + d[k][i][0] + '?')) {
    d[k].splice(i, 1);
    if (!(await persist())) return;
    masters();
  }
}

const supplier = one('payment', 'purchase', 'out', 'incoming'),
  cash = one('payment', 'collection'),
  tax = one('sales', 'invoice', 'purchase'),
  multi = cash;
const series = {
  opening: 'OB',
  orders: 'SO',
  sales: 'INV',
  jobs: 'JO',
  returns: 'DC',
  delivery: 'DC',
  invoice: 'INV',
  out: 'SDCOUT',
  incoming: 'SDCIN',
  purchase: 'PUR',
  collection: 'COL',
  payment: 'PAY',
  store: 'ST',
};
const prefix = series[k];
function documentNumber(value) {
  return String(value ?? '');
}
function fiscalYear(date) {
  const [year, month] = date.split('-').map(Number);
  const start = year - (month < 4 ? 1 : 0);
  return start + '-' + String(start + 1).slice(-2);
}
function uid() {
  return (
    crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('')
  );
}
// Upgrade old links before repeated document numbers can appear.
const legacy = new Map();
for (const r of d.log) {
  r.id ??= uid();
  r.fy ??= fiscalYear(r.f.date);
  legacy.set(r.f.no, r);
}
for (const x of d.sources) {
  if (x.originId) continue;
  const owner = legacy.get(x.origin);
  x.originId = owner?.id || uid();
  x.fy = owner?.fy || fiscalYear(x.date);
}
function nextNo(date = today) {
  const fy = fiscalYear(date);
  const records = d.log.filter((record) => series[record.k] === prefix && record.fy === fy);
  const last = records.reduce((highest, record) => {
    const [code, n] = String(record.f.no)
      .split('-')
      .map((v) => v.trim());
    return code === prefix && Number.isSafeInteger(+n) ? Math.max(highest, +n) : highest;
  }, records.length);
  return prefix + '-' + String(nextSerial(prefix, fy, last)).padStart(4, '0');
}
function syncNo() {
  const date = val('date');
  if (!date) return false;
  const fy = fiscalYear(date),
    prior = d.log[updating];
  const no = prior ? prior.f.no : nextNo(date);
  const error = prior && prior.fy !== fy ? 'Keep this saved order in its original financial year.' : '';
  $('#no').value = no;
  $('#yearHint').textContent = 'FY ' + fy + (error ? ' · ' + error : '');
  $('#yearHint').classList.toggle('danger', !!error);
  $('#date').setCustomValidity(error);
  return !error;
}
let lines = [],
  src = [],
  picked = [],
  total = 0,
  sub = 0,
  discount = 0,
  party,
  updating = -1;
let jobLine = 0, staleJob = false;
function start() {
  if (needsSetup()) return;
  window.clearEntryDraft?.();
  const today = new Date().toLocaleDateString('sv-SE');
  let id = nextNo(today);
  lines = [];
  updating = -1;
  jobLine = 0;
  staleJob = false;
  main.innerHTML =
    topbar +
    '<form>' +
    card(
      1,
      one('store') ? 'Movement details' : supplier ? 'Supplier details' : 'Customer details',
      grid(
        (one('opening') ? field('side', 'Balance type', '', ['They owe us (Dr)', 'We owe them (Cr)']) : '') +
          (one('store')
            ? field('who', one('store') ? 'Issued to / from' : 'Customer name', '', '', 'required')
            : field(
                'who',
                supplier ? 'Supplier' : 'Customer',
                '',
                names(supplier ? 'suppliers' : 'customers'),
              )) +
          field(
            'no',
            one('orders')
              ? 'Sales order no.'
              : tax && !one('purchase')
                ? 'Invoice no.'
                : one('out')
                  ? 'Our DC Out no.'
                  : 'Our entry no.',
            id,
            '',
            'readonly',
          ) +
          field('date', 'Date', today, 'date', 'required'),
      ) +
        '<div id=info></div>' +
        grid(
          {
            orders:
              field('po', 'Customer PO no.', '', '', 'required') +
              field('pod', 'PO date', today, 'date') +
              field('due', 'Delivery date', today, 'date'),
            jobs: field('order', 'Customer order no. *', '', '', 'required') + field('ref', 'Customer reference no. *', '', '', 'required'),
            sales: field('vehicle', 'Through / vehicle no.', ''),
            delivery: field('vehicle', 'Vehicle no.'),
            incoming: field('dc', 'Supplier DC no.') + field('dcd', 'Supplier DC date', today, 'date'),
            purchase:
              field('bill', 'Supplier bill no.') +
              field('bd', 'Bill date', today, 'date') +
              field('through', 'Documents through', 'By hand'),
            store: field('direction', 'Movement', '', ['Issue', 'Receipt']),
            out: field('vehicle', 'Vehicle no.'),
          }[k] || '',
        ),
    ) +
    '<div id=body></div><div id=summary></div><footer>' +
    row(
      btn('Clear', 'start()') +
        '<button class=primary>' +
        (flow || one('out') ? 'Save & preview　→' : 'Save entry') +
        '</button>',
    ) +
    '</footer></form>';
  if (flow)
    $('form footer button').onclick = () => {
      if (!picked.length || confirm('Clear this draft?')) start();
    };
  if ((flow && !one('incoming')) || one('out'))
    $('#info').insertAdjacentHTML(
      'afterend',
      '<details><summary>Shipping and print details</summary>' +
        grid(
          (one('invoice', 'returns') ? field('vehicle', 'Vehicle no.') : '') +
            field('ship', 'Ship to', '', '', 'placeholder="Same as billing address"') +
            (tax ? field('electronic', 'Electronic reference') : ''),
        ) +
        '</details>',
    );
  if (one('jobs')) {
    $('#order').oninput = () => $('#order').setCustomValidity(val('order').trim() ? '' : 'Enter the customer order number.');
  }
  $('#no').insertAdjacentHTML('afterend', '<small id=yearHint></small>');
  $('#date').oninput = $('#date').onchange = syncNo;
  syncNo();
  if ($('#side'))
    $('#side').onchange = () => {
      const label = $('#side').selectedIndex ? 'Supplier' : 'Customer';
      $('#who').parentElement.firstChild.textContent = label;
      const input = $('#find-who');
      if (input) {
        input.setAttribute('aria-label', label);
        input.placeholder = 'Search ' + label.toLowerCase();
      }
      $('#who').innerHTML = options(names($('#side').selectedIndex ? 'suppliers' : 'customers'));
      refresh();
    };
  if (one('opening') && !d.customers.length) {
    $('#side').selectedIndex = 1;
    $('#side').onchange();
  }
  if (d.last && names(supplier ? 'suppliers' : 'customers').includes(d.last) && !one('store', 'opening'))
    $('#who').value = d.last;
  if (history.state?.dashboard && one('invoice', 'returns')) {
    const pending = materialBook(d).sources.filter(x => x.k === k && x.q > (d.used[x.key] || 0));
    if (pending.length && !pending.some(x => x.party === $('#who').value)) $('#who').value = pending[0].party;
  }
  $('#who').onchange = () => {
    if (one('jobs') && updating >= 0 && d.sources.some(x => x.originId === d.log[updating].id && d.used[x.key])) {
      $('#who').value = party;
      return warnEntry('Keep the original customer when editing a job.');
    }
    if (flow && (picked.length || all('#body [id^=b][type=number],#body [id^=labour]').some(el=>el.value)) && !confirm('Switch ' + (supplier ? 'supplier' : 'customer') + ' and clear this draft?')) {
      $('#who').value = party;
      return;
    }
    for (let key of ['vehicle', 'ship', 'electronic']) if ($('#' + key)) $('#' + key).value = '';
    if (one('jobs') && updating >= 0) lines[jobLine] = current();
    else lines = [];
    refresh();
  };
  if (one('jobs')) {
    const order = $('#order'), ref = $('#ref');
    ref.insertAdjacentHTML('afterend','<small>Use the order number if there is no separate reference.</small>');
    order.oninput = () => {
      if (!ref.value.trim() || ref.value === order.dataset.previous) ref.value = order.value;
      order.dataset.previous = order.value;
    };
  }
  $('form').onsubmit = save;
  $('form').oninput = calc;
  refresh();
}
function refresh() {
  party = val('who');
  let person = one('store')
    ? null
    : (supplier || (one('opening') && $('#side').selectedIndex) ? d.suppliers : d.customers).find(
        (r) => r[0] === party,
      );
  $('#info').innerHTML = person
    ? '<dl class="partyDetails">' +
      ['Address', 'GSTIN', 'Phone']
        .map(
          (label, i) =>
            '<div><dt>' + label + '</dt><dd>' + esc(person[i + 1] || 'Not provided') + '</dd></div>',
        )
        .join('') +
      '</dl>'
    : '';
  const stock = one('delivery','returns') ? materialBook(d) : d;
  src = stock.sources
    .filter((x) => x.k == k && x.party == party)
    .map((x) => ({ ...x, ...(x.returnable && !x.materialPaise ? {materialPaise:returnableRatePaise(d.items.find(m=>m[0]===x.item))} : {}), left: +(x.q - (d.used[x.key] || 0)).toFixed(6) }))
    .filter((x) => x.left > 0 && !lines.some((y) => y.key == x.key));
  if (flow) {
    billRows(stock);
    $('form').className = 'billing';
  } else if (multi) {
    $('#body').innerHTML =
      card(
        2,
        cash ? 'Outstanding bills' : 'Pending delivery challans',
        src.length
          ? table(
              'Use|Document|' + (cash ? 'Bill no.|Due|Amount (₹)' : 'Item|Pieces|Labour value'),
              src.map((x, i) => [
                '<input type=checkbox aria-label="Select ' + i + '" id=c' + i + ' ' + '' + '>',
                esc(x.ref),
                esc(x.item) + (cash ? '<br><small>FY ' + esc(x.fy) + '</small>' : ''),
                cash ? money(x.left) : x.left,
                cash
                  ? '<input type=number min=0 step=any max=' + x.left + ' value=' + x.left + ' id=a' + i + '>'
                  : money(x.r * x.left),
              ]),
            )
          : '<p>No pending documents.</p>',
      ) +
      (cash
        ? card(
            3,
            one('collection') ? 'Collection details' : 'Payment details',
            grid(
              field('method', 'Method', '', ['Cheque', 'Bank transfer', 'Cash', 'UPI']) +
                field('cheque', 'Cheque / reference no.') +
                field('bank', 'Cheque date', today, 'date'),
            ),
          )
        : '');
  } else if (one('opening'))
    $('#body').innerHTML = card(2, 'Opening amount', grid(num('q', 'Amount (₹)', 10000)));
  else {
    $('#body').innerHTML = card(2, one('jobs') ? 'Job order items' : 'Item details',
      '<div id=entry></div><div id=lines></div>');
    entry();
  }
  if (one('payment')) {
    $('#method').closest('section').insertAdjacentHTML('beforeend',
      '<p class="hint" id="chequeHelp">Save this payment to preview and print the cheque. To reprint, open Saved records and choose View cheque.</p>');
  }
  if (flow || cash) addPendingRefresh();
  if (!tax || !$('#taxPanel') || $('#taxPanel').dataset.party !== party) {
    $('#summary').innerHTML = tax ? taxPanel() : '<section><div id=amount></div></section>';
    if (tax) $('#taxPanel').dataset.party = party;
  }
  calc();
}
function entry() {
  const items = d.items.filter(x => one('orders') ? x[1] === 'Sales item' :
    one('jobs') ? x[1] === 'Labour charge' : x[1] !== 'Returnable items');
  $('#entry').classList.toggle('salesFields', one('orders'));
  const labels = {jobs:'Finished pieces ordered',orders:'Quantity ordered',out:'Quantity sent',
    purchase:'Quantity purchased',store:'Quantity'};
  $('#entry').innerHTML = (one('jobs') ?
    '<div class="receiptMode"><label>Receipt type<select id="rawUnit"'+(updating >= 0 ? ' disabled' : '')+
    '><option value="KG">KG · By weight</option><option value="NOS">NOS · By pieces</option><option value="RETURNABLE">Returnable items</option></select></label>'+
    '<small id="receiptHint"></small></div>' : '') + grid(
    field('item', one('jobs') ? 'Raw material' : 'Item', '', items.map(x=>x[0]), 'required') +
    (one('jobs') ? num('weight','Received (kg)',0) +
      num('receivedNos','Received (Nos)',0) + num('raw','Material value (₹)',0) : '') +
    (one('jobs','out') ? field('proc','Process','',names('process')) : '') +
    (one('jobs') ? field('finished','Finished item','',items.map(x=>x[0])) +
      num('scrap','Estimated scrap per piece (kg)',0) : '') +
    num('q',labels[k] || 'Quantity',0) +
    (one('store') ? '' : num('rate', one('out') ? 'Material value per unit (₹)' :
      one('jobs') ? 'Labour per piece (₹)' : 'Rate per unit (₹)',items[0]?.[5] ?? 0))
  ) + (one('jobs') ? '<div id="returnFields" hidden>' +
    field('returnItem','Returnable item','',d.items.filter(m=>m[1]==='Returnable items').map(m=>m[0])) +
    num('returnQty','Quantity received (Nos)','') + '</div>' : '') + '<div id=details></div>' +
    row('<small id=unit></small>' + btn('＋ Add to list','addLine()','link'));
  if (one('jobs')) {
    $('#rawUnit').value = updating >= 0 ? lines[jobLine].rawUnit ?? 'KG' : 'KG';
    $('#returnQty').step = '1';
    $('#returnQty').placeholder = '0';
    $('#returnQty').required = false;
    const returnOnly = lines.length ? lines[0].rawUnit === 'RETURNABLE' : !items.length || !d.process.length;
    if (returnOnly) {
      $('#rawUnit').value = 'RETURNABLE';
      $('#rawUnit').disabled = true;
    }
    if (!returnOnly && lines.length) $('#rawUnit option[value="RETURNABLE"]').remove();
    $('#receivedNos').step = '1';
    $('#rawUnit').onchange = calc;
  }
  if ($('#q')) $('#q').step = one('jobs') || isPieces(current().u) ? 1 : 'any';
  if ($('#item'))
    $('#item').onchange = () => {
      $('#q').step = one('jobs') || isPieces(current().u) ? 1 : 'any';
      if ($('#rate') && $('#item').selectedIndex >= 0) $('#rate').value = items[$('#item').selectedIndex][5];
      calc();
    };
  if (one('jobs') && updating >= 0) {
    const x = lines[jobLine];

    if (x.rawUnit === 'RETURNABLE') {
      $('#returnItem').value = x.item;
      $('#returnQty').value = x.q;
    } else {
      for (const key of ['item','weight','raw','finished','scrap','q']) $('#' + key).value = x[key];
      $('#receivedNos').value = x.receivedNos ?? 0;
      $('#proc').value = x.process;
      $('#rate').value = x.r;
    }
    $('#entry [data-action^=addLine]').remove();
    $('form footer .primary').textContent = 'Review changes';
    $('#lines').innerHTML = lines.length > 1 ? table('Job line|Item|Pieces|', lines.map((line,i) =>
      [i+1, esc(line.finished || line.item), line.q, i === jobLine ? 'Editing' : btn('Edit', 'job-line:' + i, 'link')])) : '';
  } else if (one('jobs') && lines[0]?.rawUnit === 'RETURNABLE') {
    $('#lines').innerHTML = table('Returnable item|Received|Material value|', lines.map((x,i) =>
      [esc(x.item), x.q+' Nos',money(returnableMaterialValue([x])), btn('Remove','remove-line:'+i,'link')]));
  } else $('#lines').innerHTML = lines.length
    ? table(
        'Added item|Qty|Value|',
        lines.map((x, i) => [
          esc(x.item) + (one('jobs') ? '<br><small>Received '+receivedText(x)+'</small>' : ''),
          one('jobs') ? x.q+' Nos' : x.q,
          money(x.q * x.r),
          btn('Remove', 'remove-line:' + i + '', 'link'),
        ]),
      )
    : '';
  calc();
}

function current() {
  if (one('jobs') && val('rawUnit') === 'RETURNABLE') {
    const item = val('returnItem'), q = N('returnQty');
    const masterItem = d.items.find(m=>m[0]===item);
    const saved = d.log[updating]?.picked[jobLine];
    const materialPaise = (saved?.item === item && saved.materialPaise) || returnableRatePaise(masterItem);
    return {item, rawUnit:'RETURNABLE', receivedNos:q, q, u:'Nos', r:0, weight:0, raw:0, scrap:0,
      materialPaise, hsn:masterItem?.[3]};
  }
  let item = val('item'),
    m = d.items.find((x) => x[0] == item);
  return {
    item,
    q: N('q'),
    r: N('rate'),
    u: m?.[2],
    ...(!one('orders') ? {process: val('proc')} : {}),
    ref: val('po'),
    date: val('pod'),
    finished: val('finished'),
    ...(one('jobs') ? {rawUnit:val('rawUnit'), ...(val('rawUnit') === 'NOS' ? {receivedNos:N('receivedNos')} : {})} : {}),
    weight: one('jobs') && val('rawUnit') === 'NOS' ? 0 : N('weight'),
    kg: N('kg'),
    raw: N('raw'),
    scrap: N('scrap'),
    hsn: m?.[3],
  };
}
function switchJobLine(index) {
  if (!validLine()) return;
  lines[jobLine] = current();
  jobLine = index;
  entry();
  window.pendingDraft?.store();
}
function addLine() {
  if (!validLine()) return;
  lines.push(current());
  refresh();
  if ($('#q')) $('#q').value = 0;
  calc();
}
function calc() {
  if (!$('#amount')) return;
  if (one('jobs') && $('#rawUnit')) syncReceiptMode();
  const x = current(), q = x.q;
  if ($('#details')) $('#details').innerHTML = one('jobs') ? jobFigures(x) : '';
  if ($('#unit')) $('#unit').textContent = x.rawUnit === 'RETURNABLE' ? 'Return via material DC' : one('jobs') ? 'Finished pieces · Nos' : x.u ? 'Unit · ' + x.u : '';
  picked = flow
    ? draft()
    : multi
      ? src.flatMap((s, i) => {
          let check = $('#c' + i)?.checked;
          if (cash) $('#a' + i).disabled = !check;
          return check ? [{ ...s, q: cash ? N('a' + i) : s.left }] : [];
        })
      : one('opening')
        ? [{ item: val('side'), q: 1, r: q }]
        : [...lines, ...(q ? [x] : [])];
  if (one('jobs') && updating >= 0) {
    picked = lines.map((line, i) => i === jobLine ? x : line);
  }
  sub = picked.reduce((a, b) => a + b.q * b.r, 0);
  discount = 0;
  if (tax) calculateTax();
  else total = sub - discount;
  if (flow) {
    let submit = $('form footer .primary');
    submit.disabled = !picked.length;
    submit.textContent = one('incoming') ? 'Save supplier receipt' : 'Save & preview →';
    if (!$('#bar')) submit.insertAdjacentHTML('beforebegin', '<b id=bar></b>');
    $('#bar').textContent = picked.length
      ? one('returns')
        ? picked.length + ' selected'
        : money(total)
      : '';
  }
  if (one('payment')) {
    const cheque = val('method') === 'Cheque';
    $('#chequeHelp').hidden = !cheque;
    $('#bank').closest('label').hidden = !cheque;
    $('form footer .primary').textContent = cheque ? 'Save & preview cheque' : 'Save payment';
  }
  if (!flow && !one('opening')) $('form footer .primary').disabled = !picked.length;
  if (tax) return;
  if (one('returns') && picked.some(line=>line.returnable)) {
    $('#amount').innerHTML = row('<b>Returnable material value</b><span class=total>'+money(returnableMaterialValue(picked))+'</span>');
    return;
  }
  if (one('jobs') && (picked.length ? picked.every(line=>line.rawUnit==='RETURNABLE') : x.rawUnit==='RETURNABLE')) {
    $('#amount').innerHTML = row('<b>Returnable items received</b><span class=total>' +
      picked.reduce((n,line)=>n+line.q,0)+' Nos</span>')+
      row('<b>Material value</b><span class=total>'+money(returnableMaterialValue(picked))+'</span>');
    return;
  }
  $('#amount').innerHTML =
    row(
      '<b>' +
        (one('incoming')
          ? 'Labour charges'
          : one('delivery', 'out')
            ? 'Material value'
            : one('returns', 'store')
              ? 'Items listed'
              : cash
                ? 'Amount now'
                : tax
                  ? 'Total including GST'
                  : 'Total value') +
        '</b><span class=total>' +
        (one('returns', 'store') ? picked.length : money(total)) +
        '</span>',
    ) +
    (cash
      ? '<p>Still due on selected bills <strong>' +
        money(picked.reduce((a, b) => a + b.left - b.q, 0)) +
        '</strong></p>'
      : '');
}
async function save(e) {
  e.preventDefault();
  if (!syncNo()) return $('#date').reportValidity();
  if (one('jobs') && updating >= 0 && staleJob)
    return warnEntry('This job changed on another device. Reopen it from Saved records before saving.');
  calc();
  if (!validDocument()) return;
  if (!party.trim()) return alert('Choose a customer or supplier first.');
  if (!picked.length || picked.some((x) => x.q <= 0) || total < 0)
    return alert('Check the quantity or amount before saving.');
  if (picked.some((x) => !x.item && !one('opening'))) return alert('Choose an item before saving.');
  let f = Object.fromEntries(
      all('form input[id]:not([role=combobox]),form select[id]').map((el) => [el.id, el.value]),
    ),
    rec = {
      id: d.log[updating]?.id || window.entryDraftId(),
      fy: fiscalYear(f.date),
      k,
      title,
      f,
      picked,
      sub,
      total,
      discount,
      co: d.co?.slice(),
      person: d[supplier || (one('opening') && $('#side').selectedIndex) ? 'suppliers' : 'customers'].find(
        (x) => x[0] == f.who,
      ),
    };
  if (tax) rec.tax = breakdown;
  if (one('jobs')) {
    if (f.rawUnit === 'RETURNABLE') {
      for (const key of ['weight','raw','proc','finished','scrap','rate','item','q']) delete f[key];
    } else { delete f.returnItem; delete f.returnQty; }
    delete f[f.rawUnit === 'NOS' ? 'weight' : 'receivedNos'];
    f.order = f.order.trim();
    f.ref = f.ref.trim();
    if (!f.ref) return warnEntry('Enter the customer reference or use the order number.', $('#ref'));
    if (!f.order) return warnEntry('Enter the customer order number.');
    if (updating >= 0) {
      let plan;
      try { plan = jobUpdate(d, rec); }
      catch (error) { return warnEntry(error.message); }
      const affected = plan.documents.slice(1);
      const summary = affected.map(r => {
        const old = d.log.find(a => a.id === r.id);
        return r.f.no + (old.total === r.total ? '' : '   ' + money(old.total) + ' → ' + money(r.total));
      });
      if (!confirm('Update ' + f.no + '?' + (affected.length ?
          '\n\nThese saved documents and their reprints will change.\n' + summary.join('\n') : '') +
          '\n\nPreviously shared PDFs will stay unchanged.')) return;
      if (!(await persist(plan))) return;
      start();
      preview(rec, true);
      return;
    }
  }
  d.last = f.who;
  if (updating >= 0) {
    let prev = d.log[updating];
    if (d.sources.some((x) => x.originId === prev.id && d.used[x.key]))
      return alert('This order already has deliveries. Its original details are preserved.');
    d.sources = d.sources.filter((x) => x.originId !== prev.id);
    d.log.splice(updating, 1);
  }
  if (one('delivery') && $('#materials')) rec.movement = 'UNUSED_MATERIAL';
  d.log.unshift(rec);
  if (tax) d.taxRates = breakdown.rates;
  function source(target, ref, item, q, r, u = 'Nos', extra = {}) {
    d.sources.unshift({
      originId: rec.id,
      fy: rec.fy,
      origin: f.no,
      k: target,
      party: f.who,
      ref,
      item,
      q,
      r,
      u,
      key: uid(),
      date: f.date,
      ...extra,
    });
  }
  for (let x of picked) {
    if (x.key) d.used[x.key] = (d.used[x.key] || 0) + x.q;
    if (one('orders', 'out'))
      source(one('orders') ? 'sales' : 'incoming', f.po || f.no, x.item, x.q, x.r, x.u, {
        hsn: x.hsn,
        process: x.process,
        date: f.pod || f.date,
      });
    if (one('jobs') && x.rawUnit === 'RETURNABLE') {
      const line = returnableSource(x,f,picked.indexOf(x));
      source(line.k,line.ref,line.item,line.q,line.r,line.u,line);
    } else if (one('jobs')) {
      let a = {
        process: x.process,
        jobLine: picked.indexOf(x), customerOrder: f.order, customerRef: f.ref,
        job: f.ref || f.order || f.no,
        lc: x.r,
        hsn: d.items.find((m) => m[0] == x.finished)?.[3],
      };
      source('returns', f.order + ' · Scrap', 'Scrap', +(x.scrap * x.q).toFixed(6), 0, 'Kg', {
        ...a,
        hsn: '—',
      });
      source('delivery', f.order, x.finished, x.q, x.raw / x.q, 'Nos', a);
    }
    if (one('delivery') && x.key)
      source('invoice', f.no, x.item, x.q, x.lc, 'Nos', {
        dcLine: picked.indexOf(x), customerOrder: x.customerOrder, customerRef: x.customerRef,
        jobOrderId: x.originId,
        jobOrderNumber: x.origin,
        jobOrderLineKey: x.key,
        job: x.job,
        process: x.process,
        hsn: x.hsn,
      });
  }
  if (tax || one('opening', 'incoming'))
    source(
      supplier || f.side?.includes('Cr') ? 'payment' : 'collection',
      title,
      f.bill || f.dc || f.no,
      total,
      1,
    );
  if (!(await persist())) return;
  if (one('jobs') && rec.picked[0].rawUnit === 'RETURNABLE') {
    go('returns');
    const body = $('#body');
    if (body) {
      const message = document.createElement('p');
      message.className = 'balance';
      message.setAttribute('role','status');
      message.textContent = rec.f.no+' saved · '+rec.f.who+
        (val('who') === rec.f.who ? ' · Select items to return now or later.' : ' · Switch customer after finishing your current draft.');
      body.before(message);
    }
    return;
  }
  start();
  preview(rec, true);
}
function historyList() {
  show(
    table(
      'Number|Name|Date|',
      d.log.flatMap((r, i) =>
        r.k == k
          ? [
              [
                esc(documentNumber(r.f.no)) + (one('jobs') ? '<br><small>' +
                  esc([r.f.order, r.f.ref].filter(Boolean).join(' · ')) + '</small>' : ''),
                esc(r.f.who),
                r.f.date,
                btn(one('payment') && r.f.method === 'Cheque' ? 'View cheque' : 'View', 'view:' + i + '', 'link') +
                  (one('orders','jobs') ? btn('Edit', 'editOrder(' + i + ')', 'link') : ''),
              ],
            ]
          : [],
      ),
    ) + (d.log.some((r) => r.k == k) ? '' : 'No entries saved yet.'),
  );
}
function editOrder(i) {
  dlg.close();
  if (d.log[i].closed) return warnEntry('Reopen this job in Delivery challan before editing.');
  start();
  updating = i;
  let r = d.log[i];
  for (let [key, v] of Object.entries(r.f)) if ($('#' + key)) $('#' + key).value = v;
  if (one('jobs')) {
    $('#ref').value ||= r.f.order;
    $('#order').dataset.previous = r.f.order;
  }
  syncNo();
  lines = structuredClone(r.picked);
  refresh();
  if (!one('jobs')) $('#q').value = 0;
  calc();
  main.scrollTop = 0;
}
async function viewSaved(r) {
  if (!['delivery','returns','invoice'].includes(r.k)) return preview(r);
  // A different device may have corrected this job since the list opened.
  try {
    const state = window.billingState;
    const response = await fetch('/api/workspace?since=' + state.revision, {
      cache:'no-store', signal:AbortSignal.any([signal, AbortSignal.timeout(15000)])
    });
    if (response.status === 401) return location.reload();
    if (!response.ok) throw Error();
    const result = await response.json();
    if (signal.aborted) return;
    if (result.data && result.revision > window.billingState.revision) window.billingState = result;
    const currentRecord = window.billingState.data.log.find(row => row.id === r.id);
    if (!currentRecord || !(result.data || result.unchanged)) throw Error();
    preview(currentRecord);
  } catch {
    if (!signal.aborted) {
      dlg.close();
      warnEntry('Could not verify the latest copy. Reconnect before reprinting.');
    }
  }
}
function preview(r, saved = false) {
  if (r.k === 'jobs' && r.picked[0].rawUnit === 'RETURNABLE') {
    const balances = r.picked.map((line,i) => {
      const source = d.sources.find(s=>s.originId===r.id && s.returnable && s.jobLine===i);
      const used = d.used[source?.key] || 0;
      return [esc(line.item),line.q+' Nos',used+' Nos',(line.q-used)+' Nos'];
    });
    return show((saved ? '<div class=balance>✓ Saved '+esc(documentNumber(r.f.no))+'</div>' : '') +
      '<h2>'+esc(r.f.who)+'</h2><p>'+esc([r.f.no,r.f.order,r.f.ref,r.f.date].filter(Boolean).join(' · '))+'</p>'+
      table('Returnable item|Received|Returned|Pending',balances)+
      btn('Open material & scrap return',"go('returns')",'primary'));
  }
  if (r.k === 'payment' && r.f.method === 'Cheque') return chequePreview(r,saved);
  if (['sales', 'invoice', 'delivery', 'returns', 'out'].includes(r.k)) return paper(r, saved);
  let deliveries =
    r.k == 'orders'
      ? d.log
          .filter((y) => y.k == 'sales')
          .flatMap((y) =>
            y.picked
              .filter((x) => d.sources.some((v) => v.originId === r.id && v.key == x.key))
              .map((x) => [esc(documentNumber(y.f.no)), y.f.date, esc(x.item), x.q]),
          )
      : [];
  show(
    (saved ? '<div class=balance>✓ Saved ' + esc(documentNumber(r.f.no)) + '</div>' : '') +
      '<h2>' +
      esc(r.f.who) +
      '</h2><p>' +
      esc(documentNumber(r.f.no)) +
      ' · ' +
      r.f.date +
      '　' +
      esc(
        (r.k === 'jobs' ? [r.f.order, r.f.ref].filter(Boolean).join(' · ') : '') || r.f.direction || r.f.po || r.f.ref || (r.k === 'incoming' && r.f.dc ? 'Supplier’s DC ' + r.f.dc : ''),
      ) +
      '</p>' +
      table(
        'Item|Qty|Rate|Value',
        r.picked.map((x) => [esc(x.item) + (r.k === 'jobs' ? '<br><small>Received '+receivedText(x)+'</small>' : ''), r.k === 'jobs' ? x.q+' Nos' : x.q, money(x.r), money(x.q * x.r)]),
      ) +
      (r.tax?.inclusive != null
        ? '<section id=taxPanel>' +
          [
            ['Total before tax', r.tax.taxable, 'before'],
            ...taxes.map((t, i) => [t + ' (' + r.tax.rates[i] + '%)', r.tax.amounts[i]]),
            ['Total tax', r.tax.inclusive - r.tax.taxable, 'sum'],
            ['Total including tax', r.tax.inclusive, 'gross'],
            ...(r.k === 'purchase' || r.tax.discount ? [['Discount (' + r.tax.percent + '%)', -r.tax.discount, 'saving']] : []),
            ['Round off', r.tax.round],
            ['Final total', r.total, 'final'],
          ]
            .map(
              ([title, value, cls]) =>
                '<div class="ledgerRow ' +
                (cls || '') +
                '"><strong>' +
                esc(title) +
                '</strong><div></div><output class=figure>' +
                money(value) +
                '</output></div>',
            )
            .join('') +
          '</section>'
        : (r.tax
            ? table('Taxable value|' + taxes.join('|') + '|Round off', [
                [
                  money(r.tax.taxable),
                  ...r.tax.amounts.map((v, i) => r.tax.rates[i] + '% · ' + money(v)),
                  money(r.tax.round),
                ],
              ])
            : '') + row('<b>Total</b>' + money(r.total))) +
      (deliveries.length
        ? '<h2>Delivery history</h2>' + table('Invoice|Date|Item|Delivered', deliveries)
        : '') +
      (saved && one('orders', 'jobs')
        ? btn(
            one('orders') ? 'Create sales bill' : 'Create delivery challan',
            one('orders') ? "go('sales')" : "go('delivery')",
            'primary',
          )
        : ''),
  );
}

const taxes = ['CGST', 'SGST', 'IGST'];
let breakdown;
function taxPanel() {
  const rates = d.taxRates || (d.mode === 'IGST' ? [0, 0, d.gst] : [d.gst / 2, d.gst / 2, 0]);
  function box(id, label, v, rate = false) {
    return (
      '<div class="currency ' +
      (rate ? 'percent' : '') +
      '"><input type=number required step="' +
      (rate ? 'any' : '0.01') +
      '" ' +
      (id === 'rounding' ? '' : 'min=0') +
      ' aria-label="' +
      label +
      '" id="' +
      id +
      '" value="' +
      v +
      '" data-tax-field data-select><span>' +
      (rate ? '%' : '₹') +
      '</span></div>'
    );
  }
  const line = (name, id, rate = '', cls = '') =>
    '<div class="ledgerRow ' +
    cls +
    '"><strong>' +
    name +
    '</strong><div>' +
    rate +
    '</div><div class=figure><output id="out' +
    id +
    '"></output>' +
    (id === 'taxable' || (one('purchase') && ['netvalue', 'rounding'].includes(id)) || /^tax[0-2]$/.test(id)
      ? box(id, name, 0)
      : '') +
    '</div></div>';
  return (
    '<section id=taxPanel>' +
    row(
      '<h2><i>3</i> Bill summary</h2>' +
        row(
          btn('Edit amounts', 'toggleAmounts(this)', 'link') + btn('Reset amounts', 'resetAmounts()', 'link'),
        ),
    ) +
    line('Total before tax', 'taxable', '', 'before') +
    '<div class="ledgerRow captions"><span>Tax</span><span>Rate</span><span>Tax amount</span></div>' +
    taxes
      .map((t, i) => line(t, 'tax' + i, box('rate' + i, t + ' rate', rates[i], true), 'component'))
      .join('') +
    line('Total tax', 'sumtax', '', 'sum') +
    line('Total including tax', 'gross', '', 'gross') +
    (one('purchase') ? line('Discount', 'saving', box('discount', 'Discount percentage', 0, true), 'saving') : '') +
    line('Round off', 'rounding', '', 'rounding') +
    '<div id=notice></div>' +
    line('Final total', 'netvalue', '', 'final') +
    '<div id=amount></div></section>'
  );
}
function toggleAmounts(button) {
  let edit = $('#taxPanel').classList.toggle('editing');
  button.textContent = edit ? 'Done editing' : 'Edit amounts';
}
function resetAmounts() {
  all('#taxPanel [data-fixed]').forEach((el) => delete el.dataset.fixed);
  calc();
}
function taxEdit(el) {
  let id = el.id;
  if (id.startsWith('rate')) delete $('#tax' + id.slice(-1)).dataset.fixed;
  else if (id !== 'discount') el.dataset.fixed = 'yes';
  if (!one('purchase')) return;
  if (id !== 'netvalue') delete $('#netvalue').dataset.fixed;
  if (id === 'netvalue') delete $('#rounding').dataset.fixed;
}
function calculateTax() {
  const cents = (n) => Math.round((n + Number.EPSILON) * 100);
  function assign(id, v) {
    let el = $('#' + id);
    if (!el.dataset.fixed) el.value = (v / 100).toFixed(2);
    el.parentNode.classList.toggle('fixed', !!el.dataset.fixed);
    return cents(+el.value);
  }
  const base = cents(sub);
  const purchase = one('purchase');
  if (purchase) $('#discount').max = 100;
  let taxable = assign('taxable', Math.max(0, base));
  let rates = taxes.map((_, i) => N('rate' + i));
  let amounts = rates.map((r, i) => assign('tax' + i, Math.round((taxable * r) / 100 + 1e-8)));
  let sum = amounts.reduce((a, b) => a + b, 0),
    gross = taxable + sum;
  const percent = purchase ? N('discount') : 0,
    saving = Math.round((gross * percent) / 100 + 1e-8),
    inclusive = gross;
  discount = saving / 100;
  gross -= saving;
  // Round once, after tax and any supplier discount, using integer paise.
  const adjustment = Math.round(gross / 100) * 100 - gross;
  const target = purchase && $('#netvalue').dataset.fixed;
  const round = purchase
    ? assign('rounding', target ? cents(N('netvalue')) - gross : adjustment)
    : adjustment;
  total = (purchase ? assign('netvalue', gross + round) : gross + round) / 100;
  let output = (id, v, sign = '') => ($('#out' + id).textContent = sign + money(Math.abs(v) / 100));
  output('taxable', taxable);
  amounts.forEach((v, i) => output('tax' + i, v));
  output('sumtax', sum, sum ? '+ ' : '');
  output('gross', inclusive);
  if (purchase) output('saving', saving, saving ? '− ' : '');
  output('rounding', round, round < 0 ? '− ' : round ? '+ ' : '');
  output('netvalue', cents(total), total < 0 ? '− ' : '');
  breakdown = {
    manual: all('#taxPanel [data-fixed]').map(el => el.id),
    percent,
    discount,
    inclusive: inclusive / 100,
    rates,
    amounts: amounts.map((v) => v / 100),
    taxable: taxable / 100,
    round: round / 100,
    adjustment: (taxable - base) / 100,
  };
  let fixed = all('#taxPanel [data-fixed]').map((el) => el.getAttribute('aria-label'));
  $('#notice').textContent = fixed.length
    ? 'Manual values stay fixed until recalculated. ' +
      fixed.join(', ') +
      (target ? ' · Round off balances the net value.' : '')
    : '';
}
