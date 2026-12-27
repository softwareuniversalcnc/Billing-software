const flow = one('sales', 'delivery', 'returns', 'invoice');
function billRows() {
  sel = null;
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
    : table(
        one('sales') ? 'Order & item|Quantity for now|Pending|Add to bill' :
        'Order & item|Available|' +
          (delivery ? 'Deliver (Nos)' : 'Quantity now') +
          (delivery ? '|Weight (kg)' : '') +
          '|Left after save|Draft',
        src.map((x, i) => [
          '<b>' +
            esc(x.item) +
            '</b><br>' +
            (d.items.find((m) => m[0] === x.item)
              ? '<small>IT-' + d.items.find((m) => m[0] === x.item)[6] + '</small> · '
              : '') +
            esc(x.ref) +
            ' · ' +
            esc(x.date) +
            '<br><small>' +
            esc(x.process) +
            (one('returns') ? '' : ' · ' + money(x.r) + ' / ' + esc(x.u)) +
            '</small>',
          ...(one('sales') ? [] : [x.left + ' ' + esc(x.u) + '<br><small>of ' + x.q + '</small>']),
          '<input aria-label="' + (one('sales') ? 'Quantity for now · ' + esc(x.item) + ' · ' : 'Quantity now ') +
            i +
            '" id=b' +
            i +
            ' type=number min=0 max="' +
            x.left +
            '" step="' +
            (x.u == 'Nos' ? 1 : 'any') +
            '" placeholder="0">',
          ...(delivery
            ? [
                '<input aria-label="Weight ' +
                  i +
                  '" id=w' +
                  i +
                  ' type=number min=0 step=any placeholder="kg">',
              ]
            : []),
          '<b id=l' + i + '></b>',
          btn('Add', 'toggleRow(' + i + ')', 'link').replace('<button', '<button id=t' + i),
        ]),
      );
  $('#body').innerHTML = card(
    2,
    invoice
      ? 'Choose pending delivery challans'
      : one('sales')
        ? 'Open purchase orders'
        : delivery
          ? 'Finished pieces to deliver'
          : 'Scrap to return',
    '<p class="instruction">' +
      (invoice
        ? 'Select a DC to include all its items. Only labour is charged.'
        : one('sales')
          ? 'Enter a quantity, then select Add. Pending shows how much of the order will remain. You can edit added quantities here.'
        : 'Enter a quantity to add it to this draft. Change it here any time before saving.') +
      '</p>' +
      (src.length
        ? html
        : '<div class=hint>No pending ' +
          (invoice ? 'delivery challans' : one('sales') ? 'purchase orders' : 'job items') +
          ' for this customer.</div>' +
          btn(
            invoice ? 'Open delivery challans' : one('sales') ? 'Enter a sales order' : 'Enter a job order',
            invoice ? "go('delivery')" : one('sales') ? "go('orders')" : "go('jobs')",
            'link',
          )) +
      (one('sales') ? btn('＋ Add item without PO', 'manualLine()', 'link') + '<div id=extras></div>' : '') +
      '<div id=draft class=balance></div>',
  );
  if (delivery) offerMaterialReturn();

}
function toggleRow(i) {
  let el = $('#b' + i);
  if (one('sales') && !el.dataset.added) {
    const issue = el.dataset.limitError || inputIssue(el);
    if (issue || !(+el.value > 0)) {
      el.focus();
      return warnEntry(issue || 'Enter a quantity before adding this item.', el);
    }
    hideWarning();
    el.dataset.added = 'yes';
  } else if (+el.value || el.dataset.added) {
    delete el.dataset.added;
    clearError(el);
    el.value = '';
    if ($('#w' + i)) $('#w' + i).value = '';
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
  box.className = 'extra';
  let n = ++manualSequence;
  box.innerHTML =
    grid(
      field(
        'm' + n,
        'Sales item',
        '',
        a.map((x) => x[0]),
      ) +
        field('p' + n, 'Process', '', names('process')) +
        num('u' + n, 'Quantity', 1) +
        num('r' + n, 'Rate', a[0][5]),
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
      const added = one('sales') ? $('#b' + i).dataset.added : q;
      $('#l' + i).textContent = q > x.left || q < 0 ? '—' : +(x.left - q).toFixed(6) + ' ' + x.u;
      $('#t' + i).textContent = added ? 'Remove' : 'Add';
      $('#t' + i).closest('tr').style.background = added ? '#effaf6' : '';
      if (!added) return [];
      if ($('#w' + i)) {
        $('#w' + i).required = q > 0;
        $('#w' + i).min = q > 0 ? '0.001' : '0';
      }
    }
    return q ? [{ ...x, q, kg: N('w' + i), hsn: x.hsn || d.items.find((m) => m[0] == x.item)?.[3] }] : [];
  });
  for (let box of all('.extra')) {
    let [item, process, q, r] = box.querySelectorAll('select,input[type=number]'),
      m = d.items.find((x) => x[0] == item.value);
    list.push({ item: item.value, process: process.value, q: +q.value, r: +r.value, u: m[2], hsn: m[3] });
  }
  $('#draft').innerHTML =
    '<b>' +
    (one('invoice')
      ? new Set(list.map((x) => x.originId)).size +
        (new Set(list.map((x) => x.originId)).size === 1 ? ' DC selected' : ' DCs selected')
      : one('sales') ? list.length + (list.length === 1 ? ' item on this bill' : ' items on this bill')
      : list.length + (list.length === 1 ? ' item in this draft' : ' items in this draft')) +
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
          (one('returns') ? '' : '<strong>' + money(x.q * x.r) + '</strong>') +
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
    for (const x of next.sources) {
      if (x.party !== party || x.k !== k) continue;
      const left = +(x.q - (next.used[x.key] || 0)).toFixed(6);
      if (left > 0.00001) available.set(x.key, { ...x, left });
    }
    const removed = new Set(), changed = new Set();
    for (const row of [...picked, ...(sel ? [sel] : [])]) {
      if (!row.key) continue;
      const fresh = available.get(row.key);
      if (!fresh) removed.add(row.origin || row.ref);
      else if (fresh.left !== row.left) changed.add(row.origin || row.ref);
    }
    if (one('incoming')) {
      draft.lines = draft.lines.filter(x => available.has(x.key)).map(x => ({
        ...x, left: available.get(x.key).left,
      }));
      if (draft.source && !available.has(draft.source)) {
        draft.source = null;
        delete draft.values.q;
        delete draft.values.rate;
      }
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
