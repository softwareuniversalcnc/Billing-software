// A draft belongs to this tab and screen. Only an explicit save posts to Turso.
(() => {
  const transaction = !one('settings') && (!master || one('opening'));
  const fields = 'input[id]:not([role=combobox]),select[id],textarea[id]';
  const value = (el) => el.type === 'checkbox' ? el.checked : el.value;
  const rowFields = (box) => [...box.querySelectorAll(fields)].map(value);
  const linkedId = /^(b|labour|dc|c|a)(\d+)$/;
  let review = false;
  let draftId = uid();
  function notice(text, warning = false) {
    const form = $('main form');
    if (!form) return;
    let status = $('.draftStatus');
    if (!status) {
      status = document.createElement('p');
      status.setAttribute('role', 'status');
      form.prepend(status);
    }
    status.className = 'draftStatus' + (warning ? ' warning' : '');
    if (status.textContent !== text) status.textContent = text;
  }
  function capture() {
    const form = $('main form');
    if (!form || saving) return;
    const values = {}, fixed = [];
    for (const el of form.querySelectorAll(fields)) {
      if (el.closest('.filters,.extra,.materialRow') || ['no','source'].includes(el.id)) continue;
      values[el.id] = value(el);
      if (el.dataset.fixed) fixed.push(el.id);
    }
    return {
        revision, values, fixed, lines, review, draftId, jobLine,
        masterName: edit >= 0 ? d[k][edit][0] : null,
        order: d.log[updating]?.id,
        originalJob: one('jobs') && updating >= 0 ? d.log[updating] : undefined,
        staleJob,
        keys: src.map(x => x.key),
        added: rowEntry ? src.filter((x,i) => $('#b' + i)?.dataset.added).map(x => x.key) : undefined,
        groups: [...new Set(src.map(x => x.originId))],
        extra: all('.extra').map(rowFields),
        materials: $('#materials') ? all('.materialRow').map(rowFields) : null,
        editingAmounts: !!$('#taxPanel.editing'),
        shipping: !!$('form details')?.open,
    };
  }
  function store() {
    const draft = capture();
    if (!draft) return;
    try {
      draftStore.write(draft);
      if (!review) notice('Draft saved in this tab · Not submitted');
    } catch {
      notice('Draft storage unavailable. Keep this page open until you save.', true);
    }
  }
  function restore(saved, refreshing = false) {
    const { values } = saved;
    draftId = saved.draftId;
    if (transaction && !saved.order && d.log.some(r => r.id === draftId)) {
      draftStore.clear();
      notice('This entry was already saved. Open Saved records to view it.');
      return;
    }
    review = saved.review || saved.revision !== revision;
    function assign(el, v) {
      if (!el) { review = true; return; }
      if (el.type === 'checkbox') el.checked = v;
      else {
        el.value = v;
        if (el.value !== v) review = true;
      }
    }
    if (saved.masterName) {
      const i = d[k].findIndex(x => x[0] === saved.masterName);
      if (i < 0) throw Error();
      masters(i);
    }
    if (transaction) {
      if (saved.order) {
        updating = d.log.findIndex(r => r.id === saved.order && r.k === k);
        if (updating < 0) throw Error();
        if (one('jobs') && (saved.staleJob || (saved.originalJob && saved.revision !== revision &&
            JSON.stringify(saved.originalJob) !== JSON.stringify(d.log[updating])))) {
          staleJob = true;
        }
      }
      if ($('#side')) {
        assign($('#side'), values.side);
        $('#side').onchange();
      }
      assign($('#who'), values.who);
      if (!val('who') && !one('store')) throw Error();
      jobLine = saved.jobLine || 0;
      lines = one('incoming') ? [] : saved.lines;
      refresh();
      if (saved.materials) {
        $('#withoutJob').click();
        $('#materials').replaceChildren();
        for (const row of saved.materials) addMaterial();
      }
      for (const row of saved.extra) manualLine();
      const rows = saved.materials || saved.extra;
      all('.materialRow,.extra').forEach((box,i) => {
        // Older manual sales drafts stored [item, process, quantity, rate].
        const row = rows[i];
        const values = one('sales') && row.length === 4 ? [row[0], row[2], row[3]] : row;
        box.querySelectorAll(fields).forEach((el,j) => assign(el, values[j]));
      });
      if (one('incoming') && !saved.added) {
        // Migrate the earlier supplier receipt form by source ID.
        saved.added = saved.lines.map(x => x.key);
        for (const x of [...saved.lines, ...(saved.source ? [{key:saved.source,q:values.q,r:values.rate}] : [])]) {
          let index = saved.keys.indexOf(x.key);
          if (index < 0) index = saved.keys.push(x.key)-1;
          values['b'+index] = String(x.q ?? '');
          values['labour'+index] = String(x.r ?? '');
        }
        delete values.q;
        delete values.rate;
      }
    }
    // Row positions can change after a save on another device.
    const groups = [...new Set(src.map(x => x.originId))];
    const positions = new Map(src.map((x,i) => [x.key,i]));
    for (const [id,v] of Object.entries(values)) {
      if (one('orders') && id === 'proc') continue;
      if (one('delivery') && /^w\d+$/.test(id)) continue;
      const match = linkedId.exec(id);
      let name = id;
      if (match) {
        const [,prefix,index] = match;
        const pos = prefix === 'dc' ? groups.indexOf(saved.groups[index]) : positions.get(saved.keys[index]);
        if (pos == null || pos < 0) { review = true; continue; }
        if (prefix === 'a' && !values['c' + index]) continue;
        name = prefix + pos;
      }
      const el = document.getElementById(name);
      if (!el?.closest('main form')) { review = true; continue; }
      assign(el,v);
      if (rowEntry && match?.[1] === 'b') {
        // Older drafts included every nonzero quantity automatically.
        if (saved.added ? saved.added.includes(saved.keys[match[2]]) : +v > 0) el.dataset.added = 'yes';
        else delete el.dataset.added;
      }
      if (id === 'item') el.onchange?.();
      if (saved.fixed.includes(id)) el.dataset.fixed = 'yes';
      if (el.hasAttribute('data-dc') && v) el.closest('section').style.background = '#edf9f4';
    }
    if (one('items')) $('#f1').onchange();
    if (transaction) {
      if (one('jobs')) {
        $('#order').dataset.previous = val('order');
        $('#ref').value ||= val('order');
      }
      if ($('form details')) $('form details').open = saved.shipping;
      if (saved.editingAmounts && tax && !$('#taxPanel.editing')) toggleAmounts($('#taxPanel [data-action^=toggleAmounts]'));
      syncNo();
      calc();
    }
    if (!refreshing) notice(review ? 'Records changed. Check the restored draft, quantities and saved records before saving.'
      : 'Draft restored · Not submitted', review);
  }
  if ($('main form')) {
    try {
      const saved = draftStore.read();
      if (saved) restore(saved);
    } catch {
      notice('Could not restore the full draft. Check saved records before continuing.', true);
    }
  }
  window.pendingDraft = { capture, restore, store };
  window.entryDraftId = () => draftId;
  window.clearEntryDraft = () => {
    draftId = uid();
    review = false;
    $('.draftStatus')?.remove();
    try { draftStore.clear(); } catch { /* Storage unavailable. */ }
  };
  function changed(e) {
    if (e.target.closest('main form') && e.target.matches(fields) && !e.target.closest('.filters')) store();
  }
  listen(document, 'input', changed);
  listen(document, 'change', changed);
  listen(document, 'click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const action = button.dataset.action || '';
    if (/^(manualLine|remove-extra|addLine|remove-line|toggleRow|toggleAmounts|resetAmounts|editOrder)/.test(action)
      || ['withoutJob','moreMaterial','resumeJob'].includes(button.id)
      || button.closest('.materialRow')) store();
  });
})();
