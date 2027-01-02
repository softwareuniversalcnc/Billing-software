import { materialBook, changeJobStatus, returnableSource, mixedReceipt, returnableRatePaise } from '../src/materials.mjs';
import { nextSerial } from '../src/numbering.mjs';
import { jobUpdate } from '../src/job-update.mjs';
import { randomUUID } from 'node:crypto';
const prefixes = {
  opening: 'OB',
  orders: 'SO',
  sales: 'INV',
  jobs: 'JO',
  returns: 'DC',
  delivery: 'DC',
  invoice: 'INV',
  out: 'SDCOUT',
  incoming: 'SDCIN',
  purchase: 'PUR',
  collection: 'COL',
  payment: 'PAY',
  store: 'ST',
};
const masterKeys = ['customers', 'suppliers', 'items', 'process'];
export class Invalid extends Error {}
export class Conflict extends Error {}
function check(ok, message = 'Check the document details.') {
  if (!ok) throw new Invalid(message);
}
function scale(value, factor) {
  const n = Math.round(value * factor);
  check(Number.isFinite(value) && value >= 0 && Number.isSafeInteger(n), 'Invalid quantity or amount.');
  return n;
}
const cents = (n) => scale(n, 100);
const micro = (n) => scale(n, 1e6);
const json = JSON.stringify;
const sql = (sql, ...args) => ({ sql, args });
function mastersOf(rows) {
  const data = { customers: [], suppliers: [], items: [], process: [] };
  for (const row of rows) data[row.kind].push(JSON.parse(row.details));
  return data;
}
export async function readWorkspace(db, tokenHash, now) {
  // Authorize every SELECT in the same read snapshot and network round trip.
  const read = (query, order = '') => sql(
    query + ' WHERE EXISTS (SELECT 1 FROM sessions WHERE token_hash=? AND expires>?) ' + order,
    tokenHash, now,
  );
  return loadSnapshot(db, read);
}

// The caller supplies an authorized query builder for each read.
export async function loadSnapshot(db, read) {
  const [state, masters, docs, lines, sources] = await db.batch(
    [
      read('SELECT * FROM workspace'),
      read('SELECT * FROM masters', 'ORDER BY position'),
      read('SELECT header FROM documents', 'ORDER BY rowid DESC'),
      read('SELECT document_id,detail FROM document_lines', 'ORDER BY document_id,position'),
      read('SELECT key,line_position,detail,capacity_micro-remaining_micro AS used FROM balances', 'ORDER BY document_id,line_position'),
    ],
    'read',
  );
  if (!state.rows.length) return null;
  const { revision, preferences } = state.rows[0];
  const log = docs.rows.map((row) => ({ ...JSON.parse(row.header), picked: [] }));
  const index = new Map(log.map((r) => [r.id, r]));
  for (const line of lines.rows) index.get(line.document_id).picked.push(JSON.parse(line.detail));
  const used = {},
    pending = [];
  for (const row of sources.rows) {
    if (row.used) used[row.key] = row.used / 1e6;
    const source = JSON.parse(row.detail);
    if (['delivery','returns'].includes(source.k) && row.line_position != null) source.jobLine = row.line_position;
    if (source.k === 'invoice' && row.line_position != null) source.dcLine = row.line_position;
    pending.push(source);
  }
  const order = new Map(log.map((r, i) => [r.id, i]));
  pending.reverse().sort((a, b) => order.get(a.originId) - order.get(b.originId));
  return {
    revision,
    data: { gst: 18, ...mastersOf(masters.rows), ...JSON.parse(preferences), log, sources: pending, used },
  };
}
function amounts(record) {
  const { k, picked, total, tax, sub } = record;
  const subtotal = cents(picked.reduce((s, x) => s + x.q * x.r, 0));
  check(subtotal === cents(sub), 'Line totals do not match.');
  if (['purchase', 'invoice', 'sales'].includes(k)) {
    check(tax?.amounts?.length === 3 && tax.rates?.length === 3 && tax.percent >= 0 && tax.percent <= 100);
    tax.rates.forEach((n) => scale(n, 10000));
    const gross = cents(tax.taxable) + tax.amounts.reduce((s, x) => s + cents(x), 0);
    if (k !== 'purchase') {
      const rounded = Math.round(gross / 100);
      check(tax.percent === 0 && tax.discount === 0 && record.discount === 0 &&
        tax.round === (rounded * 100 - gross) / 100 && total === rounded,
        'Round the invoice total to the nearest rupee.');
    } else {
      check(Math.abs(tax.round) < 1, 'Round off must be less than ₹1.');
    }
    const discount = Math.round((gross * tax.percent) / 100 + 1e-8);
    check(
      Number.isFinite(tax.round) &&
        Math.round(tax.adjustment * 100) === cents(tax.taxable) - subtotal &&
        gross === cents(tax.inclusive) &&
        discount === cents(tax.discount) &&
        discount === cents(record.discount) &&
        cents(total) === gross - discount + Math.round(tax.round * 100),
      'Check tax, discount and round off.',
    );
  } else check(cents(total) === subtotal, 'Total does not match the lines.');
}
function outputs(r, x, i, emit, items) {
  const { f, k } = r;
  const add = (target, ref, item, q, rate, u, extra = {}) =>
    emit(i, { k: target, ref, item, q, r: rate, u, ...extra });
  if (k === 'orders' || k === 'out')
    add(k === 'orders' ? 'sales' : 'incoming', f.po || f.no, x.item, x.q, x.r, x.u, {
      hsn: x.hsn,
      process: x.process,
      date: f.pod || f.date,
    });
  if (k === 'jobs') {
    if (x.rawUnit === 'RETURNABLE') return emit(i,returnableSource(x,f,i));
    check(items.has(x.finished) && Number.isSafeInteger(x.q), 'Choose a finished item and whole pieces.');
    micro(x.weight);
    cents(x.raw);
    micro(x.scrap);
    const work = { jobLine: i, customerOrder: f.order, customerRef: f.ref, process: x.process, job: f.ref || f.order || f.no, lc: x.r };
    add('returns', f.order + ' · Scrap', 'Scrap', +(x.scrap * x.q).toFixed(6), 0, 'Kg', {
      ...work,
      hsn: '—',
    });
    add('delivery', f.order, x.finished, x.q, x.raw / x.q, 'Nos', {
      ...work,
      hsn: items.get(x.finished).values[3],
    });
  }
  if (k === 'delivery' && x.key)
    add('invoice', f.no, x.item, x.q, x.lc, 'Nos', {
      dcLine: i, customerOrder: x.customerOrder, customerRef: x.customerRef,
      jobOrderId: x.originId,
      jobOrderNumber: x.origin,
      jobOrderLineKey: x.key,
      job: x.job,
      process: x.process,
      hsn: x.hsn,
    });
}
// Follow immutable source IDs, never display numbers (which repeat each year).
async function reviseJob(tx, job, items, partyId, commands) {
  for (const x of job.picked) {
    check(!x.key && items.has(x.item) && (x.rawUnit === 'RETURNABLE' || items.has(x.finished)) && x.q > 0 &&
      Number.isSafeInteger(x.q) && x.u === items.get(x.item).values[2], 'Check the original job lines.');
    micro(x.weight);
    micro(x.scrap);
    cents(x.raw);
    cents(x.r);
    x.hsn = items.get(x.item).values[3];
  }
  amounts(job);
  const related = query => sql(`WITH RECURSIVE related(id) AS (
    SELECT ? UNION
    SELECT l.document_id FROM related p JOIN sources s ON s.document_id=p.id
    JOIN document_lines l ON l.source_key=s.key
    WHERE s.target IN ('delivery','returns','invoice')
  ) ${query}`, job.id);
  const [docs, lines, balances] = await tx.batch([
    related('SELECT header FROM documents WHERE id IN related'),
    related('SELECT document_id,position,detail FROM document_lines WHERE document_id IN related ORDER BY position'),
    related('SELECT * FROM balances WHERE document_id IN related'),
  ]);
  const log = docs.rows.map(row => ({...JSON.parse(row.header), picked:[]}));
  const records = new Map(log.map(r => [r.id,r]));
  for (const row of lines.rows) records.get(row.document_id).picked.push(JSON.parse(row.detail));
  const used = {};
  const sources = balances.rows.map(row => {
    const x = JSON.parse(row.detail);
    used[x.key] = (row.capacity_micro-row.remaining_micro)/1e6;
    if (row.line_position != null && x.originId === job.id) x.jobLine = row.line_position;
    if (row.line_position != null && x.k === 'invoice') x.dcLine = row.line_position;
    return x;
  });
  let updates;
  try {
    updates = jobUpdate({log, sources, used, items:[...items.values()].map(m => m.values)}, job);
  } catch (error) {
    throw new Invalid(error.message);
  }
  commands.push(sql('CREATE TABLE IF NOT EXISTS job_revisions (revision INTEGER PRIMARY KEY, job_id TEXT NOT NULL, previous TEXT NOT NULL, saved_at TEXT DEFAULT CURRENT_TIMESTAMP)'),
    sql('INSERT INTO job_revisions(revision,job_id,previous) SELECT revision+1,?,? FROM workspace WHERE id=1', job.id, json({log,sources})));
  for (const r of updates.documents) {
    const {picked, ...header} = r;
    if (r.k === 'invoice' && cents(r.sub) !== cents(records.get(r.id).sub)) amounts(r);
    commands.push(sql('UPDATE documents SET issued=?,total_paise=?,header=? WHERE id=?',
      r.f.date,cents(r.total),json(header),r.id));
    if (r.id === job.id) commands.push(sql('UPDATE documents SET party_id=? WHERE id=?',partyId,r.id));
    for (const [i,x] of picked.entries()) {
      if (r.id !== job.id && json(x) === json(records.get(r.id).picked[i])) continue;
      commands.push(sql('UPDATE document_lines SET item_id=?,quantity_micro=?,amount_paise=?,detail=? WHERE document_id=? AND position=?',
        r.k === 'returns' ? null : items.get(x.item)?.id ?? null, micro(x.q),cents(x.q*x.r),json(x),r.id,i));
    }
  }
  for (const x of updates.sources) commands.push(sql('UPDATE sources SET capacity_micro=?,detail=? WHERE key=?',micro(x.q),json(x),x.key));
  return {document:job, updates};
}
// Reconstruct the selected jobs from saved quantities inside the write transaction.
async function readJobStock(tx, ids) {
  const select = query => sql(query + ' IN (SELECT value FROM json_each(?))', json(ids));
  const [jobs, lines, rows] = await tx.batch([
    select("SELECT header FROM documents WHERE kind='jobs' AND id"),
    select('SELECT document_id,position,detail FROM document_lines WHERE document_id'),
    select('SELECT * FROM balances WHERE document_id'),
  ]);
  const log = jobs.rows.map(row => ({...JSON.parse(row.header), picked:[]}));
  const index = new Map(log.map(r => [r.id,r]));
  for (const line of lines.rows) {
    const owner = index.get(line.document_id);
    if (owner) owner.picked[line.position] = JSON.parse(line.detail);
  }
  const used = {};
  const sources = rows.rows.map(row => {
    used[row.key] = (row.capacity_micro - row.remaining_micro)/1e6;
    return {...JSON.parse(row.detail), jobLine:row.line_position ?? 0};
  });
  return {log, used, sources};
}
async function setJobStatus(tx, input, commands) {
  const {id, close} = input;
  check(typeof id === 'string' && typeof close === 'boolean');
  const stock = await readJobStock(tx,[id]);
  let change;
  try { change = changeJobStatus(stock,id,close); }
  catch (error) { throw new Invalid(error.message); }
  const {picked, ...header} = stock.log[0];
  commands.push(sql('UPDATE documents SET header=? WHERE id=?', json({...header,closed:close}),id));
  for (const x of change.material) commands.push(sql(
    'INSERT INTO sources(key,document_id,line_position,target,capacity_micro,detail) VALUES(?,?,?,?,?,?)',
    x.key,id,x.jobLine,'returns',micro(x.q),json(x)));
  if (!close) commands.push(sql("DELETE FROM sources WHERE document_id=? AND json_extract(detail,'$.unmachined')=1",id));
  return change;
}
async function documentChanges(tx, record, masters, prefs, commands) {
  const r = structuredClone(record);
  const { id, k, f, picked } = r;
  check(
    typeof id === 'string' &&
      /^[a-z0-9-]{20,64}$/i.test(id) &&
      Object.hasOwn(prefixes, k) &&
      f &&
      Array.isArray(picked) &&
      picked.length &&
      picked.length <= 250,
  );
  check(
    /^\d{4}-\d\d-\d\d$/.test(f.date) &&
      Number.isFinite(Date.parse(f.date)) &&
      new Date(f.date).toISOString().startsWith(f.date),
  );
  if (k === 'payment' && f.method === 'Cheque') {
    check(/^\d{4}-\d\d-\d\d$/.test(f.bank) && Number.isFinite(Date.parse(f.bank)) &&
      new Date(f.bank).toISOString().startsWith(f.bank), 'Enter a valid cheque date.');
  }
  const start = +f.date.slice(0, 4) - (Number(f.date.slice(5, 7)) < 4 ? 1 : 0);
  const fy = start + '-' + String(start + 1).slice(-2),
    series = prefixes[k];
  const supplier =
    ['out', 'incoming', 'payment', 'purchase'].includes(k) ||
    (k === 'opening' && f.side === 'We owe them (Cr)');
  const party = masters.find((m) => m.kind === (supplier ? 'suppliers' : 'customers') && m.name === f.who);
  check(f.who?.trim() && (party || k === 'store'), 'Choose a valid customer or supplier.');
  const items = new Map(
    masters
      .filter((m) => m.kind === 'items')
      .map((m) => [m.name, { id: m.id, values: JSON.parse(m.details) }]),
  );
  const [previous, latest, links] = await tx.batch([
    sql(
      'SELECT *, EXISTS(SELECT 1 FROM sources s JOIN document_lines l ON l.source_key=s.key WHERE s.document_id=documents.id) consumed FROM documents WHERE id=?',
      id,
    ),
    sql('SELECT coalesce(max(serial),0) last_serial FROM documents WHERE fy=? AND series=?', fy, series),
    sql(
      'SELECT b.* FROM balances b JOIN documents d ON d.id=b.document_id WHERE d.party_id=? AND target=? AND remaining_micro>0',
      party?.id ?? null,
      k,
    ),
  ]);
  const prior = previous.rows[0];
  if (k === 'jobs') {
    check(!mixedReceipt(picked), 'Use separate job orders for machining and returnable items.');
    check(!r.closed && !JSON.parse(prior?.header || '{}').closed, 'Reopen the job before editing.');
    for (const x of picked) {
      if (x.rawUnit === 'RETURNABLE') {
        const item = items.get(x.item)?.values;
        check(!x.key && item?.[1] === 'Returnable items' && item[2] === 'Nos' && x.u === 'Nos' &&
          Number.isSafeInteger(x.q) && x.q > 0 && x.q === x.receivedNos &&
          !x.process && !x.finished && x.scrap === 0 && x.weight === 0 && x.raw === 0 && x.r === 0,
          'Select a returnable item and enter a whole number received.');
        x.materialPaise = returnableRatePaise(item);
        check(x.materialPaise > 0 && Number.isSafeInteger(x.materialPaise * x.q), 'Check the returnable item price and quantity.');
        x.hsn = item[3];
        continue;
      }
      check(items.get(x.item)?.values[1] !== 'Returnable items' && items.get(x.finished)?.values[1] !== 'Returnable items',
        'Returnable items cannot be machined.');
      check(['KG','NOS'].includes(x.rawUnit ?? 'KG'), 'Choose KG or NOS.');
      if (x.rawUnit === 'NOS') {
        check(Number.isSafeInteger(x.receivedNos) && x.receivedNos > 0 &&
          x.receivedNos === x.q && x.weight === 0, 'Returnable pieces must match the received count.');
      } else check(x.weight > 0 && x.scrap * x.q < x.weight, 'Scrap per piece must be below raw weight per piece.');
    }
    check(typeof f.order === 'string' && f.order.trim() && typeof (f.ref ?? '') === 'string', 'Enter the customer order number.');
    f.order = f.order.trim();
    f.ref = (f.ref || '').trim() || f.order;
  }
  if (prior && k === 'jobs' && prior.kind === 'jobs') {
    check(prior.fy === fy && r.fy === fy && f.no === JSON.parse(prior.header).f.no, 'Keep the original job number and financial year.');
    r.person = JSON.parse(party.details);
    r.co = prefs.co;
    return reviseJob(tx, r, items, party.id, commands);
  }
  if (prior) {
    check(
      prior.kind === 'orders' && k === 'orders' && !prior.consumed && prior.fy === fy,
      'Only unfulfilled sales orders can be edited.',
    );
    commands.push(
      sql('DELETE FROM sources WHERE document_id=?', id),
      sql('DELETE FROM document_lines WHERE document_id=?', id),
      sql('DELETE FROM documents WHERE id=?', id),
    );
  }
  const serial = prior?.serial ?? nextSerial(series, fy, latest.rows[0].last_serial);
  if (r.fy !== fy || f.no !== series + '-' + String(serial).padStart(4, '0')) throw new Conflict();
  r.co = prefs.co;
  r.person = party ? JSON.parse(party.details) : undefined;
  const { picked: ignore, ...header } = r;
  const available = new Map(
    links.rows.map((row) => [row.key, { ...JSON.parse(row.detail), remaining: row.remaining_micro }]),
  );
  if (k === 'delivery' || k === 'returns') {
    const ids = [...new Set(picked.map(x => available.get(x.key)?.originId).filter(Boolean))];
    if (ids.length) {
      const stock = await readJobStock(tx,ids);
      const permitted = new Map(materialBook(stock).sources.map(x => [x.key,x]));
      for (const x of picked) {
        if (!x.key) continue;
        const source = permitted.get(x.key);
        check(source && source.k === k && available.has(x.key), 'Job closed or return unavailable. Refresh the list.');
        available.get(x.key).remaining = micro(source.q) - micro(stock.used[x.key]);
      }
    }
  }
  const seen = new Set(),
    dcIds = new Set(),
    generated = [];
  const emit = (position, data) => {
    const x = { key: randomUUID(), originId: id, fy, origin: f.no, party: f.who, date: f.date, ...data };
    generated.unshift(x);
    commands.push(
      sql(
        'INSERT INTO sources(key,document_id,line_position,target,capacity_micro,detail) VALUES(?,?,?,?,?,?)',
        x.key,
        id,
        position,
        x.k,
        micro(x.q),
        json(x),
      ),
    );
  };
  const cash = k === 'payment' || k === 'collection',
    unused = k === 'delivery' && r.movement === 'UNUSED_MATERIAL';
  if (k === 'opening')
    check(
      picked.length === 1 &&
        picked[0].q === 1 &&
        r.total > 0 &&
        ['They owe us (Dr)', 'We owe them (Cr)'].includes(f.side),
    );
  if (k === 'orders') check(f.po?.trim(), 'Enter the customer PO number.');
  if (k === 'store') check(['Issue', 'Receipt'].includes(f.direction));
  commands.push(
    sql(
      'INSERT INTO documents VALUES(?,?,?,?,?,?,?,?,?)',
      id,
      k,
      party?.id ?? null,
      f.date,
      fy,
      series,
      serial,
      cents(r.total),
      json({ ...header, total: cents(r.total) / 100 }),
    ),
  );
  for (const [i, x] of picked.entries()) {
    const amount = micro(x.q);
    check(
      amount > 0 && amount / 1e6 === x.q && typeof x.item === 'string' && x.item.trim(),
      'Check the line quantity and item.',
    );
    cents(x.r);
    let master = items.get(x.item);
    if (!x.key && k !== 'opening' && master?.values[1] === 'Returnable items')
      check(k === 'jobs' && x.rawUnit === 'RETURNABLE', 'Receive returnable items through Job orders.');
    if (x.key) {
      const a = available.get(x.key);
      check(
        a &&
          !unused &&
          !seen.has(x.key) &&
          a.originId === x.originId &&
          a.item === x.item &&
          a.u === x.u &&
          amount <= a.remaining,
        'This line is unavailable or exceeds the remaining balance.',
      );
      check(f.date >= a.date, 'A document cannot predate its source.');
      if (k !== 'incoming') check(a.r === x.r, 'The agreed rate has changed.');
      if (k === 'invoice') {
        check(x.q === a.q, 'Select the complete DC.');
        dcIds.add(a.originId);
      }
      if (k === 'delivery') delete x.kg;
      if (cash) check(cents(x.q) / 100 === x.q, 'Use two decimal places for payments.');
      seen.add(x.key);
      const { remaining, ...canonical } = a;
      Object.assign(x, canonical, { q: x.q, r: x.r, left: remaining / 1e6 });
      if (k === 'returns' && a.returnable) {
        x.materialPaise = a.materialPaise || returnableRatePaise(master?.values);
        check(x.materialPaise > 0 && Number.isSafeInteger(x.materialPaise * x.q), 'Set a valid price per piece in Masters → Items.');
      }
    } else {
      check(
        ['orders', 'jobs', 'out', 'store', 'sales', 'purchase', 'opening'].includes(k) || unused,
        'Choose a valid pending document.',
      );
      if (k !== 'opening') {
        check(master, 'Select a saved item.');
        if (unused)
          check(
            x.movement === 'UNUSED_MATERIAL' && x.u === 'Kg' && x.kg === x.q,
            'Unused material must be in kg.',
          );
        else check(x.u === master.values[2], 'Item unit does not match the master.');
      }
    }
    // Resolve after applying the order source, which may carry a labour HSN.
    if (k === 'sales') {
      x.hsn = master?.values[4] || '—';
      x.hsnType = 'material';
    }
    if (unused) x.hsn = master.values[3] || '—';
    if (!cash && /^(nos\.?|pcs?|pieces?)$/i.test(x.u))
      check(Number.isSafeInteger(x.q), 'Pieces must be whole numbers.');
    commands.push(
      sql(
        'INSERT INTO document_lines(document_id,position,source_key,item_id,quantity_micro,amount_paise,detail) VALUES(?,?,?,?,?,?,?)',
        id,
        i,
        x.key ?? null,
        cash || k === 'opening' || k === 'returns' ? null : (master?.id ?? null),
        amount,
        cents(x.q * x.r),
        json(x),
      ),
    );
    outputs(r, x, i, emit, items);
  }
  for (const a of available.values())
    if (dcIds.has(a.originId)) check(seen.has(a.key), 'All lines on each DC must be invoiced together.');
  amounts(r);
  if (['opening', 'sales', 'invoice', 'incoming', 'purchase'].includes(k) && r.total > 0)
    emit(null, {
      k: supplier ? 'payment' : 'collection',
      ref: r.title,
      item: f.bill || f.dc || f.no,
      q: cents(r.total) / 100,
      r: 1,
      u: 'Nos',
    });
  return { document: r, sources: generated };
}
export async function saveWorkspace(db, input) {
  check(input && Number.isSafeInteger(input.revision) && input.changes);
  const { revision, changes } = input;
  const tx = await db.transaction('write');
  try {
    const [state, masters] = await tx.batch(['SELECT * FROM workspace', 'SELECT * FROM masters']);
    if (state.rows[0].revision !== revision) throw new Conflict();
    const prefs = JSON.parse(state.rows[0].preferences);
    const commands = [];
    let result = {},
      action;
    const changed = masterKeys.filter((k) => Object.hasOwn(changes, k));
    check(changed.length + Number(!!changes.log) + Number(!!changes.co) + Number(!!changes.jobStatus) === 1);
    if (changes.jobStatus) {
      result.statusChange = await setJobStatus(tx, changes.jobStatus, commands);
      action = changes.jobStatus.close ? 'close-job' : 'reopen-job';
    } else if (changes.log) {
      check(!changes.log.remove?.length && changes.log.upsert?.length === 1);
      result = await documentChanges(tx, changes.log.upsert[0], masters.rows, prefs, commands);
      action = result.document.k;
      prefs.last = result.document.f.who;
      if (result.document.tax) prefs.taxRates = result.document.tax.rates;
    } else if (changes.co) {
      check(
        Array.isArray(changes.co) &&
          changes.co.length === 8 &&
          changes.co.every((v) => typeof v === 'string'),
      );
      prefs.co = changes.co;
      action = 'company';
    } else {
      action = changed[0];
      const rows = changes[action];
      check(Array.isArray(rows));
      const names = new Set();
      const existing = masters.rows.filter((m) => m.kind === action);
      for (const [i, row] of rows.entries()) {
        check(
          Array.isArray(row) &&
            typeof row[0] === 'string' &&
            row[0].trim() &&
            !names.has(row[0].toLowerCase()),
          'Use a unique name.',
        );
        names.add(row[0].toLowerCase());
        if (action === 'items') {
          const old = existing.find((m) => m.name === row[0]);
          check(
            row.length === 7 &&
              Number.isSafeInteger(row[6]) &&
              row[2] &&
              (!old || JSON.parse(old.details)[6] === row[6]),
          );
          if (row[1] === 'Returnable items') {
            const unchangedLegacy = old && JSON.parse(old.details)[1] === row[1] &&
              +JSON.parse(old.details)[5] === 0 && +row[5] === 0;
            check(row[2] === 'Nos' && (returnableRatePaise(row) || unchangedLegacy),
              'Enter the returnable price per piece in rupees and paise.');
          }
          cents(+row[5]);
          prefs.nextItem = Math.max(prefs.nextItem || 101, row[6] + 1);
        }
        commands.push(
          sql(
            'INSERT INTO masters(kind,name,details,position) VALUES(?,?,?,?) ON CONFLICT(kind,name) DO UPDATE SET details=excluded.details,position=excluded.position',
            action,
            row[0],
            json(row),
            i,
          ),
        );
      }
      for (const m of existing)
        if (!names.has(m.name.toLowerCase())) commands.unshift(sql('DELETE FROM masters WHERE id=?', m.id));
    }
    commands.push(
      sql('UPDATE workspace SET revision=revision+1,preferences=? WHERE id=1', json(prefs)),
      sql(
        'INSERT INTO audit_log(revision,action,document_id) VALUES(?,?,?)',
        revision + 1,
        action,
        result.document?.id ?? result.statusChange?.id ?? null,
      ),
    );
    await tx.batch(commands);
    await tx.commit();
    return { revision: revision + 1, ...result };
  } finally {
    if (!tx.closed) await tx.rollback();
  }
}
