export function mixedReceipt(lines) {
  return lines.some(x=>x.rawUnit === 'RETURNABLE') && lines.some(x=>x.rawUnit !== 'RETURNABLE');
}

// Transport values are integer paise, separate from labour and ledger amounts.
export function returnableRatePaise(master) {
  const value = Number(master?.[5]);
  const paise = Math.round(value * 100);
  return Number.isSafeInteger(paise) && paise > 0 && value === paise / 100 ? paise : 0;
}

export function returnableMaterialValue(lines) {
  return lines.reduce((sum,x)=>sum+(x.returnable || x.rawUnit==='RETURNABLE' ? (x.materialPaise || 0)*x.q : 0),0)/100;
}

// Returnables have a single counted balance and never produce a machining source.
export function returnableSource(line, f, jobLine) {
  return {k:'returns', returnable:true, materialPaise:line.materialPaise, jobLine, item:line.item, q:line.q, u:'Nos', r:0,
    hsn:line.hsn || '—', customerOrder:f.order, customerRef:f.ref, ref:f.order + ' · Returnable'};
}

// Allocate from cumulative piece counts so splitting a batch never loses rounding residuals.
export function materialBalance(line, delivered) {
  const kg = n => +n.toFixed(6);
  // Older records have no rawUnit. The item master unit is independent of the receipt.
  if (line.rawUnit === 'NOS') return {
    per:1, raw:delivered, scrap:kg(line.scrap * delivered),
    remaining:line.receivedNos - delivered, pieces:line.q - delivered
  };
  const per = line.q ? line.weight / line.q : 0;
  const raw = kg(per * delivered);
  const scrap = kg(line.scrap * delivered);
  return {per:kg(per), finished:kg(per - line.scrap), raw, scrap,
    finishedKg:kg(raw - scrap), remaining:kg(line.weight - raw), pieces:line.q - delivered};
}

export function materialBook(data) {
  const jobs = new Map(data.log.filter(r => r.k === 'jobs').map(r => [r.id, r]));
  const key = x => x.originId + ':' + (x.jobLine ?? 0);
  const lines = new Map();
  for (const x of data.sources) {
    if (x.k !== 'delivery') continue;
    const job = jobs.get(x.originId);
    const line = job?.picked[x.jobLine ?? 0];
    if (!line) continue;
    const delivered = data.used[x.key] || 0;
    lines.set(key(x), {job, line, delivered, delivery:x, ...materialBalance(line, delivered)});
  }
  const sources = [];
  for (const x of data.sources) {
    if (!['delivery','returns'].includes(x.k)) { sources.push(x); continue; }
    if (x.k === 'returns' && x.returnable) {
      if (jobs.get(x.originId)?.picked[x.jobLine ?? 0]?.rawUnit === 'RETURNABLE') sources.push(x);
      continue;
    }
    const info = lines.get(key(x));
    if (!info) continue;
    if (x.k === 'delivery') {
      if (!info.job.closed) sources.push(x);
    } else if (x.ref.endsWith('Scrap')) {
      info.returned = data.used[x.key] || 0;
      sources.push({...x, q: info.scrap});
    } else if (x.unmachined && info.job.closed) {
      info.materialReturned = data.used[x.key] || 0;
      sources.push(x);
    }
  }
  return {sources, lines:[...lines.values()]};
}

export function changeJobStatus(data, id, close) {
  const job = data.log.find(r => r.k === 'jobs' && r.id === id);
  if (!job || !!job.closed === close) throw Error('Job status changed. Refresh the job list.');
  const lines = materialBook(data).lines.filter(x => x.job.id === id);
  if (!lines.length || lines.length !== job.picked.length) throw Error('Check the original job lines before closing.');
  const material = [];
  for (const row of lines) {
    if (!close && row.materialReturned) throw Error('Unmachined material was already returned. This job cannot be reopened.');
    if (!close) continue;
    const pieces = row.line.rawUnit === 'NOS';
    const invalidReceipt = pieces ? row.line.receivedNos !== row.line.q : row.finished <= 0;
    if (row.remaining < 0 || invalidReceipt || (row.returned || 0) > row.scrap)
      throw Error('Check the received quantity, delivered pieces and previous scrap returns before closing.');
    if (!row.remaining) continue;
    const x = row.delivery;
    material.push({...x, key:'unmachined-'+x.key, k:'returns', ref:job.f.order+' · Unmachined',
      unmachined:true, item:row.line.item, hsn:row.line.hsn || '—', q:row.remaining, r:0, u:pieces ? 'Nos' : 'Kg'});
  }
  return {id, closed:close, material};
}

export function applyJobStatus(data, change) {
  data.log.find(r => r.id === change.id).closed = change.closed;
  data.sources = data.sources.filter(x => x.originId !== change.id || !x.unmachined).concat(change.material);
}
