const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
module.exports = async (data, page) => {
  const { createApi } = await import('../database/api.mjs');
  const { createClient } = await import('@libsql/client');
  const path = require('node:path').join(__dirname, randomUUID() + '.sqlite');
  const db = createClient({ url: 'file:' + path });
  page.once('close', () => {
    db.close();
    require('node:fs').unlinkSync(path);
  });
  const password = randomUUID();
  const api = createApi({ password, connect: () => db });
  const origin = 'https://billing.test';
  let cookie = '';
  const call = (path, method = 'GET', body) =>
    api(
      new Request(origin + '/api/' + path, {
        method,
        headers: { origin, cookie, 'content-type': 'application/json' },
        body,
      }),
    );
  assert.equal((await call('workspace')).status, 401);
  cookie = '__Host-ua_session=' + '0'.repeat(64);
  assert.equal((await call('workspace')).status, 401);
  assert.equal((await call('workspace?since=0')).status, 401);
  cookie = '';
  assert.equal(
    (await call('session', 'POST', JSON.stringify({ username: 'admin', password: 'wrong' }))).status,
    401,
  );
  const login = await call('session', 'POST', JSON.stringify({ username: 'admin', password }));
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await call('workspace')).json()).revision, 0);
  assert.deepEqual(await (await call('workspace?since=0')).json(), { unchanged: true, revision: 0 });
  assert.ok((await (await call('workspace?since=1')).json()).data);
  const commands = [];
  const add = (sql, ...args) => commands.push({ sql, args });
  const ids = new Map();
  for (const kind of ['items', 'customers', 'suppliers', 'process'])
    data[kind].forEach((row, i) => {
      const id = ids.size + 1;
      ids.set(row[0], id);
      add('INSERT INTO masters VALUES(?,?,?,?,?)', id, kind, row[0], JSON.stringify(row), i);
    });
  for (const { picked, ...r } of [...data.log].reverse()) {
    const [prefix, n] = r.f.no.split('-');
    add(
      'INSERT INTO documents VALUES(?,?,?,?,?,?,?,?,?)',
      r.id,
      r.k,
      ids.get(r.f.who) ?? null,
      r.f.date,
      r.fy,
      prefix,
      +n,
      Math.round(r.total * 100),
      JSON.stringify(r),
    );
    picked.forEach((x, i) =>
      add(
        'INSERT INTO document_lines(document_id,position,source_key,quantity_micro,amount_paise,detail) VALUES(?,?,?,?,?,?)',
        r.id,
        i,
        x.key ?? null,
        Math.round(x.q * 1e6),
        Math.round(x.q * x.r * 100),
        JSON.stringify(x),
      ),
    );
    for (const x of data.sources.filter((x) => x.originId === r.id))
      add(
        'INSERT INTO sources VALUES(?,?,NULL,?,?,?)',
        x.key,
        r.id,
        x.k,
        Math.round(x.q * 1e6),
        JSON.stringify(x),
      );
  }
  await db.batch(commands, 'write');
  const bill = structuredClone(data.log.find((r) => r.k === 'sales' && r.picked[0].key));
  bill.id = randomUUID();
  bill.f.no = 'INV-0233';
  bill.picked[0].q = 1001;
  const patch = (revision) =>
    call('workspace', 'PATCH', JSON.stringify({ revision, changes: { log: { upsert: [bill] } } }));
  assert.equal((await patch(1)).status, 409);
  const rejected = await patch(0);
  assert.equal(rejected.status, 422);
  assert.match((await rejected.json()).error, /remaining balance/);
  assert.equal((await (await call('workspace')).json()).revision, 0);
  return async (route) => {
    const req = route.request();
    const response = await call(
      new URL(req.url()).pathname.slice(5) + new URL(req.url()).search,
      req.method(),
      req.postData() || undefined,
    );
    const body = await response.text();
    if (!response.ok) console.error(response.status, body);
    return route.fulfill({ status: response.status, body, contentType: 'application/json' });
  };
};
