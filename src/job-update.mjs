// The browser previews this plan. The server recomputes it from locked records.
export function jobUpdate(data, job) {
  const previous = data.log.find(r => r.id === job.id);
  const fail = message => { throw new Error(message); };
  if (!previous || previous.k !== 'jobs' || previous.picked.length !== job.picked.length)
    fail('Keep the original job lines when correcting a saved job.');
  if (previous.closed) fail('Reopen the job before editing.');
  if (job.picked.some((x,i) => (x.rawUnit ?? 'KG') !== (previous.picked[i].rawUnit ?? 'KG')))
    fail('Keep the original raw material unit on a saved job.');
  job.picked.forEach((x,i)=>{
    const old = previous.picked[i];
    if (x.rawUnit === 'RETURNABLE' && x.item === old.item && old.materialPaise)
      x.materialPaise = old.materialPaise;
  });
  const { f } = job;
  const affected = new Map(), sources = new Map();
  const items = new Map(data.items.map(m => [m[0], m]));
  const used = key => data.used[key] || 0;
  const cents = n => Math.round(n * 100 + 1e-8);
  const remember = x => {
    if (Math.round(x.q * 1e6) < Math.round(used(x.key) * 1e6))
      fail(x.origin + ' · ' + x.item + ' already has ' + used(x.key) + (x.k === 'collection' ? ' rupees collected.' : ' ' + x.u + ' recorded.'));
    sources.set(x.key, x);
  };
  const outputs = new Map();
  for (const s of data.sources) {
    if (!outputs.has(s.originId)) outputs.set(s.originId, []);
    outputs.get(s.originId).push(s);
  }
  const linked = outputs.get(job.id) || [];
  if (previous.f.who !== f.who && linked.some(s => used(s.key)))
    fail('This job has linked challans. Keep the original customer.');
  const deliveries = new Map(linked.filter(s => s.k === 'delivery').map(s => [s.jobLine ?? 0,used(s.key)]));
  for (const s of linked) {
    const pos = s.jobLine ?? (job.picked.length === 1 ? 0 : -1);
    const x = job.picked[pos];
    if (!x) fail('Cannot identify the original job line. No records were changed.');
    if (s.returnable) {
      if (used(s.key) && s.item !== x.item) fail('Keep the original item after a return.');
      remember({...s, materialPaise:x.materialPaise, date:f.date, party:f.who, item:x.item, q:x.q, hsn:x.hsn || '—',
        customerOrder:f.order, customerRef:f.ref, ref:f.order+' · Returnable'});
      continue;
    }
    const fields = { ...s, jobLine: pos, date: f.date, party: f.who, process: x.process,
      job: f.ref || f.order, customerOrder: f.order, customerRef: f.ref || '', lc: x.r };
    if (s.k === 'delivery') remember({ ...fields, ref: f.order, item: x.finished, q: x.q,
      r: x.raw / x.q, hsn: items.get(x.finished)?.[3] });
    else if (s.k === 'returns' && s.ref.endsWith('Scrap'))
    {
      if (used(s.key) > +(x.scrap * (deliveries.get(pos) || 0)).toFixed(6))
        fail('Scrap already returned exceeds the revised scrap for delivered pieces.');
      remember({ ...fields, ref: f.order + ' · Scrap', q: +(x.scrap * x.q).toFixed(6) });
    }
  }
  for (const r of data.log) {
    if (!['delivery','returns'].includes(r.k)) continue;
    if (!r.picked.some(x => sources.has(x.key))) continue;
    if (r.f.date < f.date) fail('The job date cannot be later than ' + r.f.no + '.');
    const copy = structuredClone(r);
    copy.picked.forEach((x, i) => {
      const parent = sources.get(x.key);
      if (!parent) return;
      const original = data.sources.find(s => s.key === x.key);
      const left = +(parent.q - (original.q - (x.left ?? original.q))).toFixed(6);
      const originalRate = x.materialPaise;
      Object.assign(x, parent, { q: x.q, left });
      if (parent.returnable) x.materialPaise = originalRate;
      if (r.k !== 'delivery') return;
      const targets = (outputs.get(r.id) || []).filter(y => y.k === 'invoice');
      const target = targets.find(y => y.jobOrderLineKey === x.key || y.dcLine === i)
        || (copy.picked.length === 1 && targets.length === 1 ? targets[0] : null);
      if (!target) fail('Cannot identify the original invoice line for ' + r.f.no + '.');
      remember({ ...target, jobOrderId: job.id, jobOrderNumber: f.no, jobOrderLineKey: x.key,
        job: x.job, customerOrder: f.order, customerRef: f.ref || '', item: x.item,
        process: x.process, hsn: x.hsn, r: x.lc });
    });
    copy.sub = copy.picked.reduce((s,x) => s + x.q * x.r, 0);
    copy.total = cents(copy.sub) / 100;
    affected.set(r.id, copy);
  }
  for (const r of data.log) {
    if (r.k !== 'invoice' || !r.picked.some(x => sources.has(x.key))) continue;
    const copy = structuredClone(r);
    for (const x of copy.picked) {
      const parent = sources.get(x.key);
      if (parent) Object.assign(x, parent, { q:x.q });
    }
    const base = copy.picked.reduce((v,x) => v + x.q*x.r, 0);
    if (cents(base) !== cents(r.sub)) {
      const t = copy.tax;
      if (!t || t.adjustment || t.discount || t.manual?.length ||
          t.amounts.some((v,i) => cents(v) !== Math.round(cents(t.taxable)*t.rates[i]/100+1e-8)))
        fail(r.f.no + ' has manually adjusted amounts. Its labour value cannot be changed automatically.');
      t.taxable = cents(base)/100;
      t.amounts = t.rates.map(rate => Math.round(cents(base)*rate/100+1e-8)/100);
      const gross = cents(base) + t.amounts.reduce((v,n) => v+cents(n),0);
      t.inclusive = gross/100;
      copy.total = Math.round(gross/100);
      t.round = (copy.total * 100 - gross)/100;
      copy.f.taxable = String(t.taxable);
      t.amounts.forEach((v,i) => { copy.f['tax'+i] = String(v); });
      const due = (outputs.get(r.id) || []).find(s => s.k === 'collection');
      if (!due && copy.total) fail('No collection link for ' + r.f.no + '.');
      if (due) remember({...due, q:copy.total});
    }
    copy.sub = base;
    affected.set(r.id, copy);
  }
  return {documents:[job,...affected.values()], sources:[...sources.values()]};
}
