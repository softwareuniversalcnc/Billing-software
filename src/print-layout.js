function amountWords(value) {
  const paise = Math.round(value * 100);
  return words(Math.floor(paise / 100)) + (paise % 100 ? ' and ' + words(paise % 100) + ' Paise' : '') + ' Only';
}
function printDate(s) {
  return esc(s ? s.split('-').reverse().join('/') : '—');
}
// Use the actual source documents for older lines that predate customerOrder and customerRef.
function printLines(r) {
  const docs = new Map(d.log.map(doc => [doc.id,doc]));
  const groups = new Map();
  const lab = r.k === 'invoice';
  const items = new Map(d.items.map(item => [item[0],item]));
  for (const [i,saved] of r.picked.entries()) {
    const x = {...saved};
    const origin = docs.get(x.originId);
    const line = lab ? origin?.picked[x.dcLine] ||
      origin?.picked.find(y => y.key && y.key === x.jobOrderLineKey) ||
      origin?.picked.find(y => y.item === x.item && y.job === x.job && y.process === x.process) : x;
    const id = lab ? x.jobOrderId || line?.originId : x.originId;
    const job = docs.get(id);
    // Older sales lines stored the labour code. Never substitute it for a missing material code.
    if (r.k === 'sales' && x.hsnType !== 'material') {
      x.hsn = items.get(x.item)?.[4];
    } else if (r.k === 'delivery' && r.movement === 'UNUSED_MATERIAL') {
      x.hsn = items.get(x.item)?.[3];
    } else if (r.k === 'returns' && /scrap$/i.test(x.ref) && job?.k === 'jobs') {
      const raw = job.picked[x.jobLine ?? 0];
      x.hsn = raw?.hsn || items.get(raw?.item)?.[3];
    } else if ((lab || r.k === 'delivery' || r.k === 'returns') && (!x.hsn || x.hsn === '—')) {
      x.hsn = items.get(x.item)?.[3];
    }
    const order = job?.k === 'jobs' ? job.f.order : x.customerOrder || line?.customerOrder;
    const customerRef = (job?.k === 'jobs' ? job.f.ref : x.customerRef || line?.customerRef)?.trim();
    const ref = lab ? customerRef || order || line?.job || x.job : customerRef;
    // A reference can span jobs. Keep the original DC lines intact in the ledger.
    const key = lab && ref ? ref : i;
    if (!groups.has(key)) groups.set(key,{...x,order,refNo:ref,q:0,dcNumbers:new Map(),charges:new Map()});
    const row = groups.get(key);
    row.q = +(row.q + x.q).toFixed(6);
    if (lab) {
      const chargeKey = JSON.stringify([x.item,x.process,x.hsn,x.u,x.r]);
      if (!row.charges.has(chargeKey)) row.charges.set(chargeKey,{...x,q:0});
      const charge = row.charges.get(chargeKey);
      charge.q = +(charge.q + x.q).toFixed(6);
      const code = origin?.f.no || x.origin || x.ref;
      const fy = origin?.fy || x.fy || (x.date && fiscalYear(x.date)) || '';
      if (!row.dcNumbers.has(fy)) row.dcNumbers.set(fy,new Set());
      row.dcNumbers.get(fy).add(String(code).replace(/^DC-\s*/i,''));
    }
    if (r.k === 'sales' && origin?.k === 'orders') {
      row.ref = origin.f.po;
      row.date = origin.f.pod || x.date;
    }
  }
  return [...groups.values()];
}
// Keep long lists printable without repeating a quantity or charging a line twice.
function dcLists(numbers) {
  const lists = [];
  for (const [year,set] of [...numbers].sort(([a],[b]) => a.localeCompare(b))) {
    const codes = [...set].sort((a,b) => a.localeCompare(b,'en',{numeric:true}));
    for (let n=0; n<codes.length; n+=30)
      lists.push('<b>DC - ' + esc(codes.slice(n,n+30).join(', ')) + '</b>' +
        (numbers.size > 1 ? ' (FY ' + esc(year) + ')' : ''));
  }
  return lists;
}
function printedTaxes(r) {
  const split = r.f.mode !== 'IGST';
  const rate = Number(r.f.gst || 0);
  const rates = split ? [rate/2,rate/2,0] : [0,0,rate];
  const amounts = rates.map(n => Math.round(r.sub * n) / 100);
  const tx = r.tax || {rates,amounts,taxable:r.sub,round:+(r.total-r.sub-amounts.reduce((a,b)=>a+b,0)).toFixed(2)};
  return [
    ['Taxable value',tx.taxable],
    ...taxes.map((name,i) => [name + ' @ ' + tx.rates[i] + '%',tx.amounts[i]]),
    ...(tx.discount ? [['Discount (' + tx.percent + '%)',-tx.discount]] : []),
    ['Round off',tx.round || 0],
  ];
}
function paper(r, saved) {
  const {k:type,f,total} = r, sale = type === 'sales', lab = type === 'invoice', bill = sale || lab;
  const out = type === 'out', returns = type === 'returns', unused = r.movement === 'UNUSED_MATERIAL';
  const person = r.person || (out ? d.suppliers : d.customers).find(x => x[0] === f.who) || [];
  const co = (r.co || d.co || []).map(esc);
  const name = {sales:'Tax Invoice · Sales', invoice:'Tax Invoice · LC', out:'Supplier Delivery Challan',
    returns:'Material / Scrap Return Challan', delivery:unused ? 'Delivery Challan' : 'Delivery Challan · LC'}[type];
  const purpose = out ? 'Material sent to the supplier for processing.' : returns ?
    'Return of material / scrap to the customer.' : unused ? 'Unused material returned to the customer.' :
    'Return of finished pieces after machining.';
  const note = lab ? 'Labour charges only. No sale of goods.' : sale ? '' : returns ?
    'Customer material / scrap returned. No sale involved.' : 'Material value only. No sale involved.';
  const head = `<div class=letter><strong>UNIVERSAL AUTOMATION</strong><br>${co[0] || ''}
    <br>${[co[1],co[2]].filter(Boolean).join('　·　')}<br><b>GSTIN　${co[3] || '—'}</b></div>
    <div class=pair><div><b>Billed To:</b><br>${esc(f.who)}<br>${esc(person[1])}
    <br>GSTIN　${esc(person[2] || '—')}<br>Vehicle No.　${esc(f.vehicle || '—')}</div>
    <div><strong class=printTitle>${name}</strong>${bill ? 'Invoice' : 'Challan'} No.　<b>${esc(documentNumber(f.no))}</b>
    <br>Date　${printDate(f.date)}${bill ? '<br>Electronic Ref. No.　'+esc(f.electronic || '—') : ''}</div></div>
    <div class=pair><div><b>Shipped To:</b><br>${esc(f.ship || 'Same as billing address')}</div>
    <div>${bill ? '<b><u>Bank details</u></b><br>' + ['Bank','Branch','Account No.','IFSC'].map((s,i)=>
      s+'　'+(co[i+4] || '—')).join('<br>') : '<b>Purpose of transport</b><br>'+purpose+'<br>No sale involved.'}</div></div>`;
  const reference = !out && !unused;
  const valued = returns && r.picked.some(x=>x.returnable && x.materialPaise);
  const columns = ['S.No', ...(reference ? [sale ? 'PO & Date' : lab ? 'Ref. No.' : 'Order / Ref.'] : []),
    lab ? 'Description / Our DC' : 'Description of Goods','HSN / SAC',...(sale ? [] : [valued ? 'Type' : 'Process']),'Qty',
    ...(valued ? ['Rate (₹)','Material value (₹)'] : returns ? ['Unit','Type'] : [bill ? 'Rate per unit' : 'Material rate','Amount (₹)'])];
  const lines = printLines(r);
  const rows = lines.flatMap((x,i) => {
    const [first,...continued] = dcLists(x.dcNumbers);
    const ref = lab ? esc(x.refNo || '—') : sale ? (x.ref ? esc(x.ref) + (x.date ? '<br>'+printDate(x.date) : '') : '—') :
      [x.order && 'Ord. No: '+esc(x.order), x.refNo && 'Ref. No: '+esc(x.refNo)].filter(Boolean).join('<br>') || '—';
    const unit = esc(x.u || '');
    const cells = [i+1,...(reference ? [ref] : []),esc(x.item)+(first ? '<br>'+first : ''),esc(x.hsn || '—'),
      ...(sale ? [] : [valued ? (x.returnable ? 'Returnable' : x.unmachined ? 'Unmachined' : 'Scrap') : x.returnable ? '—' : esc(x.process)]), x.q + (returns && !valued ? '' : ' '+unit),
      ...(valued ? (x.returnable && x.materialPaise ?
        [money(x.materialPaise/100).slice(1),money(returnableMaterialValue([x])).slice(1)] : ['—','—']) :
        returns ? [unit,x.returnable ? 'Returnable' : x.unmachined ? 'Unmachined material' : /scrap$/i.test(x.ref) ? 'Scrap' : 'Material'] :
        [money(x.r).slice(1),money(x.r*x.q).slice(1)])];
    const render = values => '<tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
    if (lab && x.charges.size > 1) {
      // Index each breakdown so a wrapped item name cannot misidentify its rate.
      const charges = [...x.charges.values()];
      const stacked = read => charges.map((c,n)=>'('+ (n+1) +') '+read(c)).join('<br>');
      cells[2] = stacked(c=>esc(c.item)) + '<br>' + first;
      cells[3] = stacked(c=>esc(c.hsn || '—'));
      cells[4] = stacked(c=>esc(c.process));
      cells[5] = stacked(c=>c.q+' '+esc(c.u));
      cells[6] = stacked(c=>money(c.r).slice(1));
      cells[7] = money(charges.reduce((sum,c)=>sum+c.q*c.r,0)).slice(1);
    }
    return [render(cells),...continued.map(list => render([i+1,ref,
      'DCs (continued)<br>'+list,'','','','','']))];
  });
  const weight = q => +q.toFixed(6) + ' kg';
  const summary = [];
  let totalLabel = bill ? 'Total' : 'Material value', final = money(total);
  if (returns) {
    let scrap = 0, material = 0, pieces = 0;
    for (const x of lines) {
      if (isPieces(x.u)) pieces += x.q;
      else if (/scrap$/i.test(x.ref)) scrap += x.q;
      else material += x.q;
    }
    if (scrap) summary.push(['Scrap', weight(scrap)]);
    if (material) summary.push(['Material', weight(material)]);
    if (pieces) summary.push([lines.some(x=>x.returnable) ? 'Items' : 'Material', pieces+' Nos']);
    totalLabel = pieces ? 'Total' : 'Total weight';
    final = [pieces && pieces+' Nos', (material || scrap) && weight(material+scrap)].filter(Boolean).join(' · ');
    if (valued) {
      totalLabel = 'Material value';
      final = money(returnableMaterialValue(lines));
    }
  } else summary.push(...(bill ? printedTaxes(r) : [['Material value',total]]));
  const foot = `<div class="pair printSummary"><div>${bill ? '<b><u>Amount in words</u></b><br>Rupees '+amountWords(total) :
      returns ? '<b>Material / scrap returned</b><br>Customer-owned goods. No sale involved.' : note}</div><div>${summary.map(([key,v])=>
      row(key+'<span>'+(returns ? v : (key==='Round off' && v>0 ? '+' : '')+money(v).slice(1))+'</span>')).join('')}</div></div>`;
  const widths = sale ? [5,16,33,10,10,12,14] :
    reference ? [5,16,21,10,12,10,12,14] : [5,29,11,15,11,14,15];
  const template = (part,last) => `<div class="sheet tradeSheet"><div class=copy></div>${head}
    <div class=printItems><table><colgroup>${widths
      .map(w=>'<col class=width'+w+'>').join('')}</colgroup><thead><tr>${columns.map(c=>'<th>'+c+'</th>').join('')}</tr></thead>
    <tbody>${part.join('')}<tr class=space>${columns.map((c,i)=>'<td>'+(i===(reference?2:1)?'E &amp; O.E.'+(lab?'<br>'+note:''):'')+'</td>').join('')}</tr></tbody></table></div>
    ${last ? foot : ''}<div class=sign><div><u>Declaration</u><br>We declare that the particulars in this document are true and correct.</div>
    <div>Receiver’s signature</div><div>${row('<b>'+(last ? totalLabel : 'Continued')+'</b><b>'+(last ? final : '')+'</b>')}
    <div class=signCompany>For Universal Automation</div><div class=signLabel>Authorised signatory</div></div></div></div>`;
  const sheets = paginateTrade(rows,template);
  if (!sheets.length) {
    show('<p>'+(saved ? 'Entry saved. ' : '')+'This document has more text than fits on A4. Check the address and item details before printing.</p>');
    return;
  }
  const copies = ['Original', 'Duplicate', 'Triplicate'];
  show(
    '<div class="row controls billTools"><b>' + (saved ? 'Saved · ' : '') + name + '　' + esc(documentNumber(f.no)) +
    '</b><div class=copyChoice role=group aria-label="Copies to print">' +
    copies.map((label,i)=>'<button type=button aria-pressed="'+(i===0)+'">'+label+'</button>').join('')+
    '</div><div class=exportActions><button class=primary disabled>Share PDF</button><button disabled>Download PDF</button><button data-action="print">Print</button><button>Zoom in</button></div><div class=copyInfo aria-live=polite></div><small role=status></small></div><div class=copyPages></div>');
  dlg.classList.add('printing');
  dlg.classList.remove('magnify');
  dlg.onclose = () => dlg.classList.remove('printing','magnify');
  const buttons = [...dlg.querySelectorAll('.copyChoice button')];
  const pages = dlg.querySelector('.copyPages');
  const tools = dlg.querySelector('.billTools');
  function selectCopies() {
    const selected = copies.filter((_,i)=>buttons[i].getAttribute('aria-pressed')==='true');
    tools.querySelector('.copyInfo').textContent = selected.length
      ? selected.map(label => ({Original:'Original',Duplicate:'Duplicate (filing)',Triplicate:'Triplicate (delivery vehicle)'})[label]).join(' · ')
      : 'Select at least one copy to print or share.';
    pages.replaceChildren();
    tools.querySelectorAll('.exportActions button').forEach(button=>button.disabled=!selected.length);
    if (!selected.length) {
      tools.pdfGeneration = null;
      tools.querySelector('small').textContent = '';
      return;
    }
    for (const name of selected) {
      sheets.forEach((sheet,i)=>{
        const frame = document.createElement('div');
        frame.className = 'tradeFrame';
        const copy = sheet.cloneNode(true);
        copy.querySelector('.copy').textContent = name+'　·　'+(i+1)+' / '+sheets.length;
        frame.append(copy);
        pages.append(frame);
      });
    }
    preparePDF(documentNumber(f.no) + '_FY' + fiscalYear(f.date));
  }
  buttons.forEach(button=>button.onclick=()=>{
    button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
    selectCopies();
  });
  selectCopies();
}

// Measure real line wrapping at print scale, including the space needed for totals.
function paginateTrade(rows,template) {
  const probe = document.createElement('div'), pages = [];
  probe.className = 'paperProbe';
  document.body.append(probe);
  try {
    for (let start=0; start<rows.length;) {
      let end = Math.min(start+9,rows.length);
      for (;;) {
        probe.innerHTML = template(rows.slice(start,end),end===rows.length);
        const box = probe.querySelector('.printItems');
        if (box.scrollHeight <= box.clientHeight + 1) break;
        if (end===start+1) return [];
        end--;
      }
      pages.push(probe.firstChild);
      start = end;
    }
    return pages;
  } finally { probe.remove(); }
}
