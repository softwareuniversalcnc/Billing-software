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
  const [state, masters, docs, lines, sources] = await db.batch(
    [
      read('SELECT * FROM workspace'),
      read('SELECT * FROM masters', 'ORDER BY position'),
      read('SELECT header FROM documents', 'ORDER BY rowid DESC'),
      read('SELECT document_id,detail FROM document_lines', 'ORDER BY document_id,position'),
      read('SELECT key,detail,capacity_micro-remaining_micro AS used FROM balances', 'ORDER BY document_id,line_position'),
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
    pending.push(JSON.parse(row.detail));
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
      check(tax.percent === 0 && tax.discount === 0 && record.discount === 0 &&
        tax.round === -(gross % 100) / 100 && total === Math.floor(gross / 100),
        'Customer invoices can only deduct the remaining paise.');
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
    check(items.has(x.finished) && Number.isSafeInteger(x.q), 'Choose a finished item and whole pieces.');
    micro(x.weight);
    cents(x.raw);
    micro(x.scrap);
    const work = { process: x.process, job: f.ref || f.order || f.no, lc: x.r };
    add('returns', f.order + ' · Scrap', 'Scrap', +(x.scrap * x.q).toFixed(4), 0, 'Kg', {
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
      jobOrderId: x.originId,
      jobOrderNumber: x.origin,
      jobOrderLineKey: x.key,
      job: x.job,
      process: x.process,
      hsn: x.hsn,
    });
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
  const [previous, next, links] = await tx.batch([
    sql(
      'SELECT *, EXISTS(SELECT 1 FROM sources s JOIN document_lines l ON l.source_key=s.key WHERE s.document_id=documents.id) consumed FROM documents WHERE id=?',
      id,
    ),
    sql('SELECT coalesce(max(serial),0)+1 n FROM documents WHERE fy=? AND series=?', fy, series),
    sql(
      'SELECT b.* FROM balances b JOIN documents d ON d.id=b.document_id WHERE d.party_id=? AND target=? AND remaining_micro>0',
      party?.id ?? null,
      k,
    ),
  ]);
  const prior = previous.rows[0];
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
  const serial = prior?.serial ?? next.rows[0].n;
  if (r.fy !== fy || f.no !== series + '-' + String(serial).padStart(4, '0')) throw new Conflict();
  r.co = prefs.co;
  r.person = party ? JSON.parse(party.details) : undefined;
  const { picked: ignore, ...header } = r;
  const available = new Map(
    links.rows.map((row) => [row.key, { ...JSON.parse(row.detail), remaining: row.remaining_micro }]),
  );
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
  if (k === 'jobs') check(f.order?.trim() && f.ref?.trim());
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
      if (k === 'delivery') check(micro(x.kg) > 0, 'Enter the weight delivered.');
      if (cash) check(cents(x.q) / 100 === x.q, 'Use two decimal places for payments.');
      seen.add(x.key);
      const { remaining, ...canonical } = a;
      Object.assign(x, canonical, { q: x.q, r: x.r, left: remaining / 1e6 });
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
    check(changed.length + Number(!!changes.log) + Number(!!changes.co) === 1);
    if (changes.log) {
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
        result.document?.id ?? null,
      ),
    );
    await tx.batch(commands);
    await tx.commit();
    return { revision: revision + 1, ...result };
  } finally {
    if (!tx.closed) await tx.rollback();
  }
}
