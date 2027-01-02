const kgText = value => Number(value.toFixed(6)).toLocaleString('en-IN',{maximumFractionDigits:6}) + ' kg';
const rawText = (line, n) => line.rawUnit === 'NOS' ? n.toLocaleString('en-IN')+' Nos' : kgText(n);
const receivedText = line => line.rawUnit === 'RETURNABLE' ? line.q+' Nos · Returnable' : rawText(line, line.rawUnit === 'NOS' ? line.receivedNos : line.weight);
function syncReceiptMode() {
  const direct = val('rawUnit') === 'RETURNABLE';
  const regular = $('#entry > .grid');
  const returns = $('#returnFields');
  regular.hidden = direct;
  returns.hidden = !direct;
  for (const field of regular.querySelectorAll('select,input:not([role=combobox])')) {
    field.disabled = direct;
    if (direct) clearError(field);
  }
  for (const field of returns.querySelectorAll('select,input:not([role=combobox])')) {
    field.disabled = !direct;
    if (!direct) clearError(field);
  }
  const missing = direct ? !val('returnItem') : !val('item') || !val('proc');
  const add = $('#entry [data-action^=addLine]');
  if (add) add.disabled = missing;
  if (direct) {
    $('#receiptHint').textContent = missing ? 'Add a returnable item in Masters → Items first.' :
      'Use a separate JO for machining. Return these items in batches through Material & scrap return.';
    return;
  }
  const pieces = val('rawUnit') === 'NOS';
  const q = $('#q');
  if (pieces !== q.readOnly) {
    clearError(q);
    if (pieces) q.dataset.kgTarget = q.value;
    else q.value = q.dataset.kgTarget || '0';
    q.readOnly = pieces;
  }
  if (pieces) q.value = $('#receivedNos').value;
  for (const field of [$('#weight'),$('#receivedNos')]) {
    field.disabled = pieces === (field.id === 'weight');
    field.closest('label').hidden = field.disabled;
    if (field.disabled) clearError(field);
  }
  $('#receiptHint').textContent = missing ? 'Add a labour charge item and process in Masters first.' : pieces
    ? 'One raw piece makes one finished piece. The finished count updates automatically.'
    : 'Enter the weight received and the number of finished pieces ordered.';
}
function massGrid(rows) {
  return '<dl class="massGrid">' + rows.map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>';
}
function jobFigures(x) {
  if (x.rawUnit === 'RETURNABLE') return !x.item ? '' : x.materialPaise ?
    massGrid([['Price per piece',money(x.materialPaise/100)],['Material value',money(returnableMaterialValue([x]))]]) :
    '<p class="hint">Set the price per piece in Masters → Items before saving.</p>';
  const m = materialBalance(x, x.q);
  if (x.rawUnit === 'NOS') return massGrid([
    ['Received',receivedText(x)], ['Finished pieces',rawText(x,x.q)],
    ['Estimated scrap',kgText(m.scrap)], ['Material value / piece',money(x.q ? x.raw / x.q : 0)]
  ]);
  return massGrid([
    ['Raw material / piece', kgText(m.per)],
    ['Finished weight / piece', m.finished < 0 ? 'Check scrap' : kgText(m.finished)],
    ['Finished weight', m.finishedKg < 0 ? 'Check scrap' : kgText(m.finishedKg)],
    ['Estimated scrap', kgText(m.scrap)],
    ['Material value / piece',money(x.q ? x.raw / x.q : 0)]
  ]);
}
// Display numbers repeat in April. Keep the saved ID as the group and action key.
function deliveryGroups(stock) {
  const groups = new Map();
  for (const line of stock.lines) {
    const {job} = line;
    if (job.f.who !== party) continue;
    if (!groups.has(job.id)) groups.set(job.id,{job,rows:[]});
    groups.get(job.id).rows.push(line);
  }
  return [...groups.values()].map(({job,rows}) => ({
    job,rows,status:job.closed ? 'Closed' : rows.some(m=>m.pieces>0) ? 'Open' : 'Fully delivered'
  })).sort((a,b)=>Number(!!a.job.closed)-Number(!!b.job.closed));
}
function jobControls(groups) {
  if (!groups.length) return;
  const table = $('#body .scroll table');
  const body = table.tBodies[0];
  const inputs = new Map(src.map((x,i)=>[x.key,$('#b'+i).closest('tr')]));
  table.classList.add('jobTable');
  table.rows[0].cells[0].textContent='Finished item';
  const filterRows = [];
  for (const {job,rows,status} of groups) {
    const {no,order,ref,date} = job.f;
    const band = body.insertRow();
    band.className = 'jobBand';
    const cell = band.insertCell();
    cell.colSpan = 4;
    const locked = rows.some(m=>m.materialReturned);
    const action = locked ? 'View details' : job.closed ? 'Reopen JO' : 'Close JO';
    const delivered = rows.reduce((sum,m)=>sum+m.delivered,0);
    const ordered = rows.reduce((sum,m)=>sum+m.line.q,0);
    const info = [order && 'Order '+order,ref && 'Ref. '+ref, date.split('-').reverse().join('/')];
    cell.innerHTML = '<div class="jobBar"><div><strong>'+esc(no)+'</strong> <span>'+status+'</span>'+
      '<small>'+esc(info.filter(Boolean).join(' · '))+'</small></div><div class="jobProgress">'+
      '<b>'+delivered+' of '+ordered+'</b> pieces delivered</div>'+
      '<button type="button" class="jobAction" aria-label="'+action+' '+esc(no+' · '+order+' · FY '+job.fy)+'">'+action+'</button></div>';
    cell.querySelector('button').onclick=()=>reviewDeliveryJob(job,rows,locked);
    for(const m of rows) {
      const x=m.delivery;
      let el=inputs.get(x.key);
      if(el) body.append(el);
      else {
        el=body.insertRow();
        el.className='jobDone';
        const item=el.insertCell();
        item.colSpan=4;
        item.textContent=[x.item,x.process,m.delivered+' of '+m.line.q+' delivered'].filter(Boolean).join(' · ');
      }
      filterRows.push({el,band,x:{...x,customerOrder:order,customerRef:ref,status}});
    }
  }
  table.jobRows=filterRows;
}
function reviewDeliveryJob(job,rows,locked) {
  if (picked.length || src.some((_,i) => N('b'+i)))
    return warnEntry('Save or clear this delivery before changing a job order.');
  const close = !job.closed;
  const verb = locked ? 'Job details' : close ? 'Close' : 'Reopen';
  show('<h2>'+verb+' '+esc(job.f.no)+'</h2><p>'+esc([party,'Order '+job.f.order,
    job.f.ref && 'Ref. '+job.f.ref,'FY '+job.fy].filter(Boolean).join(' · '))+'</p>'+
    (rows.length>1 ? '<p>This applies to all '+rows.length+' machining lines in this job order.</p>' : '')+
    '<div id="reviewLines"></div><button type="button" class="primary" id="confirmJob"></button>');
  const confirmButton = $('#confirmJob');
  $('#reviewLines').innerHTML = rows.map(m => '<h3>'+esc(m.line.finished)+' · '+esc(m.line.process)+'</h3>'+
    massGrid([
      ['Delivered', m.delivered+' of '+m.line.q+' Nos'],
      ['Undelivered',m.pieces+' Nos'],
      ['Raw material used',rawText(m.line,m.raw)],
      ['Unmachined to return',rawText(m.line,m.remaining - (m.materialReturned || 0))],
      ['Scrap generated (est.)',kgText(m.scrap)],
      ['Scrap still to return',kgText(Math.max(0,m.scrap - (m.returned || 0)))]
    ])).join('') + '<p class="hint">'+(locked ? 'Unmachined material has already been returned. This job cannot be reopened.' :
      job.closed ? 'Reopening resumes deliveries and removes the pending unmachined return.' :
      'Closing stops further deliveries. Remaining raw material and outstanding scrap will be listed in Material & scrap return. Invoicing stays open.')+'</p>';
  confirmButton.textContent = (close ? 'Close ' : 'Reopen ') + job.f.no;
  confirmButton.disabled = locked;
  confirmButton.hidden = locked;
  confirmButton.onclick = async () => {
    dlg.close();
    try { changeJobStatus(d, job.id, close); }
    catch (error) { return warnEntry(error.message); }
    if (!await persist(null, {id:job.id,close})) return;
    refresh();
    $('#pendingStatus').textContent = job.f.no + (close ? ' closed. Review pending material and scrap returns.' : ' reopened for delivery.');
  };
}
