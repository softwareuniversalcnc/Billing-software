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
          x.left + ' ' + esc(x.u) + '<br><small>of ' + x.q + '</small>',
          '<input aria-label="Quantity now ' +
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
  if (+el.value) {
    el.value = '';
    if ($('#w' + i)) $('#w' + i).value = '';
  } else el.focus();
  calc();
}
function toggleDC(j, on) {
  $('#dc' + j).closest('section').style.background = on ? '#edf9f4' : 'white';
  calc();
}
function manualLine() {
  let a = d.items.filter((x) => x[1] == 'Sales item');
  if (!a.length) return alert('Add a sales item in Masters first.');
  let box = document.createElement('section');
  box.className = 'extra';
  let n = Date.now();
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
      $('#l' + i).textContent = +(x.left - q).toFixed(4) + ' ' + x.u;
      $('#t' + i).textContent = q ? 'Remove' : 'Add';
      $('#t' + i).closest('tr').style.background = q ? '#effaf6' : '';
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
