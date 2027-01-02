// Source keys identify individual order lines, even when document numbers repeat in another year.
function jobReference(x) {
  const dc = d.log.find((r) => r.id === x.originId);
  const linked =
    dc?.picked.find((line) => line.originId === x.jobOrderId && line.key === x.jobOrderLineKey) ||
    dc?.picked.find((line) => line.item === x.item && line.job === x.job && line.process === x.process);
  return [x.jobOrderNumber || linked?.origin, x.customerOrder, x.customerRef || (!x.customerOrder && x.job)].filter(Boolean).join(' · ');
}

let warningTimer, warnedField;
function hideWarning() {
  clearTimeout(warningTimer);
  document.getElementById('entryWarning')?.remove();
  warnedField = null;
}
function warnEntry(message, field) {
  hideWarning();
  const notice = document.createElement('div');
  notice.id = 'entryWarning';
  notice.setAttribute('role', 'alert');
  notice.innerHTML =
    '<span aria-hidden="true">!</span><div><strong>Check this entry</strong><div></div></div><button type="button" aria-label="Dismiss warning">×</button>';
  notice.querySelector('div div').textContent = message;
  notice.querySelector('button').onclick = hideWarning;
  document.body.append(notice);
  warnedField = field;
  warningTimer = setTimeout(hideWarning, 8000);
  return false;
}
function clearError(el) {
  if (el.dataset.limitError) {
    el.setCustomValidity('');
    delete el.dataset.limitError;
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
    document.getElementById('error-' + el.id)?.remove();
  }
  if (el === warnedField) hideWarning();
}
function rejectEntry(el, message) {
  if (!el) return warnEntry(message);
  clearError(el);
  el.dataset.limitError = message;
  el.setCustomValidity(message);
  el.setAttribute('aria-invalid', 'true');
  const hint = document.createElement('small');
  hint.className = 'limitError';
  hint.id = 'error-' + el.id;
  hint.textContent = message;
  el.setAttribute('aria-describedby', hint.id);
  el.after(hint);
  return warnEntry(message, el);
}
const isPieces = (unit) => /^(nos\.?|pcs?|pieces?)$/i.test(unit);
function quantityIssue(x, left) {
  const ref = [x.origin, x.ref !== x.origin ? x.ref : '', x.item].filter(Boolean).join(' · ');
  if (cash) return ref + ' — Only ' + money(left) + ' is still due.';
  const fmt = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 6 });
  return (
    ref +
    ' — Only ' +
    fmt(left) +
    ' ' +
    x.u +
    ' remaining (' +
    fmt(x.q - left) +
    ' of ' +
    fmt(x.q) +
    ' already recorded).'
  );
}
function inputIssue(el) {
  const n = el.valueAsNumber,
    id = el.id;
  if (!Number.isFinite(n)) return '';
  if (n > Number.MAX_SAFE_INTEGER) return 'Enter a smaller value.';
  const source = /^[ab]\d+$/.test(id) ? src[Number(id.slice(1))] : null;
  if (n < 0 && el.min === '0') return 'Enter a positive value or clear this field.';
  if (source && n > source.left) return quantityIssue(source, source.left);
  if (id === 'returnQty' && !Number.isSafeInteger(n)) return 'Enter a whole number of returnable items.';
  if (id === 'receivedNos' && !Number.isSafeInteger(n)) return 'Enter a whole number of raw pieces.';
  if (id === 'discount' && n > 100) return 'Discount cannot exceed 100%.';
  if (((id === 'q' && one('opening')) || /^a\d+$/.test(id)) && Number(n.toFixed(2)) !== n)
    return 'Enter an amount with at most two decimal places.';
  const itemName = el.closest('.extra')?.querySelector('select')?.value || val('item');
  const unit = source?.u || d.items.find((m) => m[0] === itemName)?.[2];
  if (/^(q|[ub]\d+)$/.test(id) && Number(n.toFixed(6)) !== n) return 'Enter up to six decimal places.';
  if (
    !cash &&
    !one('opening') &&
    /^(q|[ub]\d+)$/.test(id) &&
    (one('jobs') || isPieces(unit)) &&
    !Number.isSafeInteger(n)
  )
    return 'Enter a whole number of pieces.';
  return '';
}
listen(document,
  'input',
  (event) => {
    const el = event.target;
    if (el.type !== 'number' || !el.closest('form')) return;
    clearError(el);
    const issue = inputIssue(el);
    if (issue) {
      el.value = '';
      rejectEntry(el, issue);
    }
  },
  true,
);
listen(document,
  'invalid',
  (event) => {
    const el = event.target;
    if (!el.closest('form') || el.type !== 'number') return;
    event.preventDefault();
    const msg =
      el.dataset.limitError ||
      inputIssue(el) ||
      (/^w\d+$/.test(el.id) ? 'Enter the weight for the pieces being delivered.' : el.validationMessage);
    if (!el.dataset.limitError) rejectEntry(el, msg);
    else warnEntry(msg, el);
    if (!el.closest('[hidden]')) el.focus();
  },
  true,
);
function validLine() {
  if (one('jobs') && val('rawUnit') === 'RETURNABLE') {
    if (val('returnItem') && !current().materialPaise) return warnEntry('Set the price per piece in Masters → Items.');
    if (!val('returnItem')) return warnEntry('Choose a returnable item first.');
    if (!Number.isSafeInteger(N('returnQty')) || N('returnQty') <= 0)
      return rejectEntry($('#returnQty'), 'Enter a whole number greater than zero.');
    return true;
  }
  const el = $('#q');
  if (!el) return false;
  if (el.dataset.limitError) return warnEntry(el.dataset.limitError, el);
  if (one('jobs') && val('rawUnit') === 'NOS' && !N('receivedNos'))
    return rejectEntry($('#receivedNos'), 'Enter the number of raw pieces received.');
  if (one('jobs') && val('rawUnit') !== 'NOS' && !(N('weight') > N('scrap') * N('q')))
    return warnEntry('Received weight must exceed estimated scrap. Check the values in kg.');
  if (!el.valueAsNumber || el.valueAsNumber < 0)
    return rejectEntry(el, 'Enter a quantity greater than zero.');
  for (const field of all('#entry input[type=number]:enabled')) {
    const issue = inputIssue(field);
    if (issue) return rejectEntry(field, issue);
    if (!field.reportValidity()) return false;
  }
  return true;
}
function validDocument() {
  if (one('payment') && val('method') === 'Cheque' && !val('bank'))
    return warnEntry('Enter the cheque date before saving.', $('#bank'));
  if (typeof saving !== 'undefined' && saving) return false;
  if (!Number.isFinite(total) || !Number.isFinite(sub))
    return warnEntry('Check the rates and quantities. The amount is too large.');
  for (const field of all('form input[type=number]:enabled')) {
    const issue = field.dataset.limitError || inputIssue(field);
    if (issue) return rejectEntry(field, issue);
  }
  if (rowEntry) {
    for (const [i, item] of src.entries()) {
      const field = $('#b' + i);
      const rate = $('#labour' + i);
      if (rate && field.dataset.added && rate.value === '')
        return warnEntry('Enter the labour rate for ' + item.item + '.', rate);
      if ((+field.value > 0 || rate?.value) && !field.dataset.added)
        return warnEntry('Select Add for ' + item.item + ' or clear its quantity before saving.', field);
      if (field.dataset.added && !(+field.value > 0))
        return warnEntry('Enter a quantity for ' + item.item + ' or select Remove.', field);
    }
  }
  if (one('purchase') && Math.abs(breakdown.round) >= 1)
    return warnEntry('Round off must be less than ₹1. Use Discount for a supplier discount.');
  if (one('jobs') && mixedReceipt(picked))
    return warnEntry('Use separate job orders for machining and returnable items.');
  if (one('jobs') && picked.some(x => x.rawUnit !== 'RETURNABLE' && (!x.process || !x.finished)))
    return warnEntry('Choose a process and finished item for machining.');
  if (one('jobs') && picked.some(x => ['RETURNABLE','NOS'].includes(x.rawUnit) && (!Number.isSafeInteger(x.receivedNos) || x.q !== x.receivedNos)))
    return warnEntry('Check the received piece count.');
  if (one('jobs') && picked.some(x => (x.rawUnit ?? 'KG') === 'KG' && !(x.weight > x.scrap * x.q)))
    return warnEntry('Received weight must exceed estimated scrap. Check the values in kg.');
  const validSources = one('returns','delivery') ? materialBook(d).sources : d.sources;
  const seen = new Set();
  const parents = {
    sales: 'orders',
    delivery: 'jobs',
    returns: 'jobs',
    invoice: 'delivery',
    incoming: 'out',
  };
  for (const row of picked) {
    if ((row.returnable || row.rawUnit === 'RETURNABLE') && !row.materialPaise)
      return warnEntry('Set the price per piece for '+row.item+' in Masters → Items.');
    if (!Number.isFinite(row.q) || row.q <= 0)
      return warnEntry('Enter a quantity or amount greater than zero.');
    if (!cash && isPieces(row.u) && !Number.isSafeInteger(row.q))
      return warnEntry('Enter a whole number of pieces.');
    if (!row.key) {
      if (one('delivery') && $('#materials') && row.movement === 'UNUSED_MATERIAL' && row.kg > 0) continue;
      if (one('delivery', 'returns', 'invoice', 'incoming', 'payment', 'collection'))
        return warnEntry('Select a pending document first.');
      continue;
    }
    const source = validSources.find((x) => x.key === row.key);
    const parent = source && d.log.find((r) => r.id === source.originId);
    if (
      !parent ||
      source.k !== k ||
      source.party !== party ||
      parent.f.who !== party ||
      row.originId !== parent.id ||
      (parents[k] && parent.k !== parents[k])
    )
      return warnEntry('This item does not belong to the selected account. Refresh and select it again.');
    if (seen.has(row.key)) return warnEntry('This line is already included. Change its quantity instead.');
    seen.add(row.key);
    const left = +(source.q - (d.used[row.key] || 0)).toFixed(6);
    if (
      one('invoice') &&
      !parent.picked.some(
        (line) =>
          line.originId &&
          (!source.jobOrderId || source.jobOrderId === line.originId) &&
          (!source.jobOrderLineKey || line.key === source.jobOrderLineKey) &&
          line.item === source.item &&
          line.q === source.q,
      )
    )
      return warnEntry(source.ref + ' has no matching job delivery. Check the original challan.');
    if (one('invoice') && (left !== source.q || row.q !== left))
      return warnEntry(source.ref + ' has already been invoiced or changed. Refresh the pending list.');
    if (row.q > left) return warnEntry(quantityIssue(source, left));
  }
  if (one('invoice')) {
    const ids = new Set(picked.map((x) => x.originId));
    if (d.sources.some((x) => x.k === 'invoice' && ids.has(x.originId) && !seen.has(x.key)))
      return warnEntry('Include every item on the selected challan. Refresh the pending list.');
  }
  if (one('opening') && total <= 0)
    return rejectEntry($('#q'), 'Enter an opening balance greater than zero.');
  return true;
}
