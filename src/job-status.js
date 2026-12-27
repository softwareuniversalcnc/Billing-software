const kgText = value => Number(value.toFixed(6)).toLocaleString('en-IN',{maximumFractionDigits:6}) + ' kg';
function massGrid(rows) {
  return '<dl class="massGrid">' + rows.map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>';
}
function jobFigures(x) {
  const m = materialBalance(x, x.q);
  return massGrid([
    ['Raw material / piece', kgText(m.per)],
    ['Finished weight / piece', m.finished < 0 ? 'Check scrap' : kgText(m.finished)],
    ['Finished weight', m.finishedKg < 0 ? 'Check scrap' : kgText(m.finishedKg)],
    ['Estimated scrap', kgText(m.scrap)],
    ['Material value / piece',money(x.q ? x.raw / x.q : 0)]
  ]);
}
function jobControls() {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'manageJobs';
  button.textContent = 'Close job order';
  const controls = document.createElement('div');
  controls.className = 'materialActions';
  const extra = $('#withoutJob');
  extra.before(controls);
  controls.append(button, extra);
  button.onclick = () => {
    if (picked.length || src.some((_,i) => N('b'+i)))
      return warnEntry('Save or clear this delivery before closing a job.');
    const jobs = d.log.filter(r => r.k === 'jobs' && r.f.who === party);
    if (!jobs.length) return warnEntry('No job orders for this customer.');
    const stock = materialBook(d);
    show('<h2>Close or reopen a job order</h2><p>'+esc(party)+'</p>'+
      '<label>Job order<select id="reviewJob">'+jobs.map((r,i) =>
        '<option value="'+i+'">'+esc([r.f.no, r.f.order, r.f.ref, r.fy, r.closed ? 'Closed' : 'Open'].filter(Boolean).join(' · '))+'</option>').join('')+
      '</select></label><div id="reviewLines"></div><button type="button" class="primary" id="confirmJob"></button>');
    const select = $('#reviewJob'), confirmButton = $('#confirmJob');
    select.value = String(Math.max(0,jobs.findIndex(j => !j.closed)));
    select.onchange = () => {
      const job = jobs[+select.value];
      const rows = stock.lines.filter(m => m.job.id === job.id);
      const locked = rows.some(m => m.materialReturned);
      $('#reviewLines').innerHTML = rows.map(m => '<h3>'+esc(m.line.finished)+' · '+esc(m.line.process)+'</h3>'+
        massGrid([
          ['Delivered', m.delivered+' of '+m.line.q+' Nos'],
          ['Undelivered',m.pieces+' Nos'],
          ['Raw material used',kgText(m.raw)],
          ['Unmachined to return',kgText(m.remaining - (m.materialReturned || 0))],
          ['Scrap generated (est.)',kgText(m.scrap)],
          ['Scrap still to return',kgText(Math.max(0,m.scrap - (m.returned || 0)))]
        ])).join('') + '<p class="hint">'+(locked ? 'Unmachined material has already been returned. This job cannot be reopened.' :
          job.closed ? 'Reopening resumes deliveries and removes the pending unmachined return.' :
          'Closing stops further deliveries. Remaining raw material and outstanding scrap will be listed in Material & scrap return. Invoicing stays open.')+'</p>';
      confirmButton.textContent = job.closed ? 'Reopen job order' : 'Confirm closure';
      confirmButton.disabled = !!locked;
    };
    select.onchange();
    confirmButton.onclick = async () => {
      const job = jobs[+select.value];
      const close = !job.closed;
      dlg.close();
      try { changeJobStatus(d, job.id, close); }
      catch (error) { return warnEntry(error.message); }
      if (!await persist(null, {id:job.id,close})) return;
      refresh();
      $('#pendingStatus').textContent = job.f.no + (close ? ' closed. Review pending material and scrap returns.' : ' reopened for delivery.');
    };
  };
}
