const rowEntry = one('sales', 'delivery', 'returns', 'incoming');
const flow = rowEntry || one('invoice');
function itemRows() {
  const incoming = one('incoming');
  const pieces = src.every(x => isPieces(x.u));
  const quantity = one('returns') ? 'Returning now' : one('delivery') ? 'Pieces to deliver'
    : incoming ? (pieces ? 'Pieces received' : 'Quantity received') : 'Quantity to bill';
  const heading = incoming ? 'Supplier DC out & item' : one('sales') ? 'Purchase order & item' : 'Job order & item';
  const action = one('sales') ? 'Add to bill' : incoming ? 'Add to receipt' : 'Add to DC';
  const rate = pieces ? 'Labour / piece (₹)' : 'Labour / unit (₹)';
  return table([heading, quantity, ...(incoming ? [rate] : []), 'Pending', action].join('|'),
    src.map((x,i) => {
      const id = d.items.find(m => m[0] === x.item)?.[6];
      const refs = [...new Set([x.origin, x.customerOrder || x.ref, x.customerRef].filter(Boolean))];
      const detail = [id && 'IT-' + id, x.returnable && (x.q+' received · '+(x.q-x.left)+' returned · '+(x.materialPaise ? money(x.materialPaise/100)+' each' : 'Set price in Masters → Items')), !one('sales') && x.process, one('sales') && money(x.r) + ' / ' + x.u].filter(Boolean);
      const label = esc(x.item + ' · ' + x.origin + (one('returns') ? ' · '+x.u : ''));
      return [
        one('delivery') ? '<b>'+esc(x.item)+'</b><br><small>'+esc(detail.join(' · '))+'</small>' :
        '<b>' + (x.returnable ? 'Returnable · ' : x.unmachined ? 'Unmachined · ' : '') + esc(x.item) + (one('returns') ? ' ('+esc(x.u)+')' : '') + '</b><br>' +
          esc(refs.join(' · ')) + ' · ' + esc(x.date.split('-').reverse().join('/')) +
          '<br><small>' + esc(detail.join(' · ')) + '</small>',
        '<input aria-label="' + quantity + ' · ' + label + '" id=b' + i +
          ' type=number min=0 max="' + x.left + '" step="' + (isPieces(x.u) ? 1 : 'any') + '" placeholder="0">',
        ...(incoming ? ['<input aria-label="' + rate + ' · ' + label + '" id=labour' + i +
          ' type=number min=0 step=any placeholder="₹">'] : []),
        '<b id=l' + i + '></b>',
        btn('Add', 'toggleRow(' + i + ')', 'link').replace('<button', '<button id=t' + i),
      ];
    }));
}
function billRows(stock) {
  let invoice = one('invoice'),
    delivery = one('delivery');
  let groups = invoice ? [...new Set(src.map((x) => x.originId))] : [];
  let html = invoice
    ? groups
        .map((ref, j) => {
          let rows = src.filter((x) => x.originId === ref);
          return (
            '<section class=dc><label class=row><span><input class="dcCheck" type=checkbox id=dc' +
            j +
            ' data-dc="' +
            j +
            '">　' +
            esc(rows[0].ref) +
            '　 ·　' +
            esc(rows[0].date) +
            '</span><b>' +
            money(rows.reduce((a, x) => a + x.left * x.r, 0)) +
            '</b></label>' +
            table(
              'Job order / reference|Item & process|Pieces|Labour / piece|Taxable value',
              rows.map((x) => [
                esc(jobReference(x)),
                esc(x.item) + ' · ' + esc(x.process),
                x.left,
                money(x.r),
                money(x.left * x.r),
              ]),
            ) +
            '</section>'
          );
        })
        .join('')
    : itemRows();
  const groupsByJob = delivery ? deliveryGroups(stock) : [];
  const heading = {
    invoice:'Choose delivery challans to invoice', sales:'Open purchase orders',
    incoming:'Items received from supplier', delivery:'Finished pieces to deliver', returns:'Material, scrap & returnable items'
  }[k];
  const instructions = {
    invoice:'Select a DC to include all its items. Only labour is charged.',
    sales:'Enter the quantity to bill, then select Add.',
    incoming:'Enter the quantity received and the labour rate, then select Add.',
    delivery:'Enter the number of pieces delivered on this DC, then select Add.',
    returns:'Enter the quantity in the unit shown for each item, then select Add. Close the job to return unmachined material.'
  }[k];
  const parent = {invoice:'delivery', sales:'orders', incoming:'out', delivery:'jobs', returns:'jobs'}[k];
  const emptyLabel = {invoice:'delivery challans', sales:'purchase orders', incoming:'supplier DCs',
    delivery:'finished pieces', returns:'material, scrap or returnable items'}[k];
  const openLabel = {orders:'Open sales orders', jobs:'Open job orders',
    delivery:'Open delivery challans', out:'Open supplier DC out'}[parent];
  $('#body').innerHTML = card(
    2,
    heading,
    (one('sales') ? '<div class="materialActions">'+btn('＋ Add item without PO', 'manualLine()')+'</div><div id=extras></div>' : '') +
    (src.length || groupsByJob.length
      ? '<p class="instruction">' + instructions +
        (invoice ? '' : ' Edit added quantities in the same row.') + '</p>' + html
      : '<div class="hint pendingEmpty"><span>No pending ' + emptyLabel +
        ' for this ' + (one('incoming') ? 'supplier' : 'customer') + '.' +
        (one('returns') ? ' Close the job to return unmachined material.' : '') + '</span>' +
        btn(openLabel, "go('" + parent + "')", 'openSource') + '</div>') +
    '<div id=draft class=balance></div>',
  );
  if (delivery) { offerMaterialReturn(); jobControls(groupsByJob); }

}
function toggleRow(i) {
  let el = $('#b' + i);
  const rate = $('#labour' + i);
  if (!el.dataset.added) {
    const issue = el.dataset.limitError || inputIssue(el);
    if (issue || !(+el.value > 0)) {
      el.focus();
      return warnEntry(issue || 'Enter a quantity before adding this item.', el);
    }
    if (rate && (rate.value === '' || !rate.validity.valid)) {
      rate.focus();
      return warnEntry('Enter the supplier labour rate. Enter 0 if there is no charge.', rate);
    }
    hideWarning();
    el.dataset.added = 'yes';
  } else if (+el.value || el.dataset.added) {
    delete el.dataset.added;
    clearError(el);
    el.value = '';
    if (rate) { clearError(rate); rate.value = ''; }
  } else el.focus();
  calc();
}
function toggleDC(j, on) {
  $('#dc' + j).closest('section').style.background = on ? '#edf9f4' : 'white';
  calc();
}
let manualSequence = 0;
function manualLine() {
  let a = d.items.filter((x) => x[1] == 'Sales item');
  if (!a.length) return alert('Add a sales item in Masters first.');
  let box = document.createElement('section');
  box.className = 'extra salesFields';
  let n = ++manualSequence;
  box.innerHTML =
    grid(
      field(
        'm' + n,
        'Sales item',
        '',
        a.map((x) => x[0]),
      ) +
        num('u' + n, 'Quantity', '') +
        num('r' + n, 'Rate per unit (₹)', a[0][5]),
    ) + btn('Remove', 'remove-extra', 'link');
  $('#extras').append(box);
  box.querySelector('select').onchange = (e) => {
    box.querySelectorAll('input[type=number]')[1].value = a[e.target.selectedIndex][5];
    calc();
  };
  calc();
}
function draft() {
  if (one('delivery') && $('#materials')) return materialDraft();
  let refs = [...new Set(src.map((x) => x.originId))];
  let list = src.flatMap((x, i) => {
    let q = one('invoice') ? ($('#dc' + refs.indexOf(x.originId)).checked ? x.left : 0) : N('b' + i);
    if (!one('invoice')) {
      const added = $('#b' + i).dataset.added;
      $('#l' + i).textContent = q > x.left || q < 0 ? '—' : +(x.left - q).toFixed(6) + ' ' + x.u;
      $('#t' + i).textContent = added ? 'Remove' : 'Add';
      $('#t' + i).closest('tr').style.background = added ? '#effaf6' : '';
      if (!added) return [];
    }
    return q ? [{ ...x, q, r:one('incoming') ? N('labour'+i) : x.r,
      hsn: one('sales') ? d.items.find(m => m[0] === x.item)?.[4] || '—'
        : x.hsn || d.items.find(m => m[0] === x.item)?.[3] }] : [];
  });
  for (let box of all('.extra')) {
    let [item, q, r] = box.querySelectorAll('select,input[type=number]'),
      m = d.items.find((x) => x[0] == item.value);
    if (q.value === '') continue;
    list.push({ item: item.value, q: +q.value, r: +r.value, u: m[2], hsn: m[4] || '—' });
  }
  $('#draft').innerHTML =
    '<b>' +
    (one('invoice')
      ? new Set(list.map((x) => x.originId)).size +
        (new Set(list.map((x) => x.originId)).size === 1 ? ' DC selected' : ' DCs selected')
      : list.length + (list.length === 1 ? ' item added' : ' items added')) +
    '</b>' +
    list
      .map(
        (x) =>
          '<div class="draftLine"><span>' +
          esc(x.item) +
          '<small>' +
          esc(x.ref || 'No PO') +
          (x.fy ? ' · FY ' + esc(x.fy) : '') +
          '</small></span><span>' +
          x.q +
          ' ' +
          esc(x.u) +
          (x.returnable ? '<strong>'+money(returnableMaterialValue([x]))+'</strong>' : one('returns') ? '' : '<strong>' + money(x.q * x.r) + '</strong>') +
          '</span></div>',
      )
      .join('');
  return list;
}

function refreshButton(id, label) {
  return '<button type="button" class="quietRefresh" id="' + id + '" aria-label="' + label +
    '" title="' + label + '"><svg aria-hidden="true" viewBox="0 0 24 24">' +
    '<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg><span>Refresh</span></button>';
}

function addPendingRefresh() {
  const label = {
    sales: 'Refresh POs',
    delivery: 'Refresh job orders',
    returns: 'Refresh job orders',
    invoice: 'Refresh DCs',
    incoming: 'Refresh supplier DCs out',
    collection: 'Refresh outstanding bills',
    payment: 'Refresh outstanding bills',
  }[k];
  const heading = $('#body h2');
  const group = document.createElement('div');
  group.className = 'refreshHeading';
  heading.before(group);
  group.append(heading);
  group.insertAdjacentHTML('beforeend', refreshButton('refreshPending', label));
  group.insertAdjacentHTML('afterend', '<small id="pendingStatus" role="status"></small>');
  $('#refreshPending').onclick = refreshPendingList;
}

// Refresh the authenticated snapshot without leaving this entry or posting it.
async function refreshPendingList() {
  if (saving) return;
  const form = $('main form');
  const button = $('#refreshPending');
  const draft = window.pendingDraft.capture();
  const previous = new Map(src.map(x => [x.key, x]));
  const oldNumber = val('no');
  const hasDraft = !!$('.draftStatus');
  form.inert = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const latest = await fetchLatestWorkspace();
    if (!latest) return;
    const next = latest.data;
    if (!next[supplier ? 'suppliers' : 'customers'].some(row => row[0] === party)) throw Error();

    const available = new Map();
    for (const x of materialBook(next).sources) {
      if (x.party !== party || x.k !== k) continue;
      const left = +(x.q - (next.used[x.key] || 0)).toFixed(6);
      if (left > 0) available.set(x.key, { ...x, left });
    }
    const removed = new Set(), changed = new Set();
    for (const row of picked) {
      if (!row.key) continue;
      const fresh = available.get(row.key);
      if (!fresh) removed.add(row.origin || row.ref);
      else if (fresh.left !== row.left) changed.add(row.origin || row.ref);
    }
    snapshot = next;
    d = structuredClone(snapshot);
    revision = latest.revision;
    draft.revision = revision;
    window.pendingDraft.restore(draft, true);
    if (hasDraft) window.pendingDraft.store();

    const id = x => one('invoice') ? x.originId : x.key;
    const oldIds = new Set([...previous.values()].map(id));
    const ids = new Set(src.map(id));
    const added = [...ids].filter(key => !oldIds.has(key)).length;
    const note = added ? added + ' new' : 'Up to date';
    $('#pendingStatus').textContent = note + ' · ' + ids.size + (one('invoice') ? ' pending DCs' : ' pending lines');
    const changes = [];
    if (removed.size) changes.push('No longer pending: ' + [...removed].join(', '));
    if (changed.size) changes.push('Balance changed: ' + [...changed].join(', '));
    if (oldNumber !== val('no')) changes.push('Entry number changed to ' + val('no'));
    if (changes.length) {
      const warning = changes.join('. ') + '. Review the entry before saving.';
      $('#pendingStatus').textContent = warning;
      warnEntry(warning);
    }
  } catch {
    $('#pendingStatus').textContent = 'Could not refresh. Check your connection and try again.';
  } finally {
    form.inert = false;
    button.removeAttribute('aria-busy');
  }
}
