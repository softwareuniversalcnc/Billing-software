import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const screens = JSON.parse(await readFile('src/screens.json', 'utf8'));
test('only production routes and public assets are published', async () => {
  assert.equal(new Set(screens.map((s) => s.path)).size, 20);
  const expected = [
    'chevron.svg',
    'robot.svg',
    'index.html',
    'session.js',
    'application.css',
    'application.js',
    'styles.css',
    'vendor',
    ...screens.map((s) => s.path),
  ];
  assert.deepEqual((await readdir('dist')).sort(), expected.sort());
  const session = await readFile('dist/session.js', 'utf8');
  new Script(session);
  assert.match(session, /api\/session/);
  assert.doesNotMatch(session, /SCREEN_PATHS/);
  for (const { path } of screens) {
    assert.deepEqual((await readdir('dist/' + path)).sort(), ['index.html']);
    const code = await readFile('dist/application.js', 'utf8');
    assert.doesNotMatch(
      code,
      /resetBook|Sample data|sampleBook|sampleMode|mockups|localStorage|sessionStorage|TURSO_|Kaveri Engineering|Vega Motors|practice=|Demo copy/i,
    );
    const html = await readFile('dist/' + path + '/index.html', 'utf8');
    assert.match(html, /form hidden/);
    assert.match(html, /src="\/session.js"/);
  }
});

test('admin setup rejects seven characters and accepts eight', async () => {
  const { createApi } = await import('../database/api.mjs');
  const { createClient } = await import('@libsql/client');
  const db = createClient({ url: 'file::memory:' });
  const origin = 'https://billing.test';
  try {
    for (const [password, expected] of [['1234567', 503], ['12345678', 200]]) {
      const api = createApi({ password, connect: () => db });
      const response = await api(new Request(origin + '/api/session', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password }),
      }));
      assert.equal(response.status, expected);
      if (expected === 200) {
        assert.match(response.headers.get('set-cookie'), /Max-Age=604800/);
        const remaining = await db.execute("SELECT expires - unixepoch() AS seconds FROM sessions");
        assert.ok(Math.abs(remaining.rows[0].seconds - 604800) < 5);
      }
    }
  } finally {
    db.close();
  }
});

test('workspace reads and writes require a valid active session', async () => {
  const { createApi } = await import('../database/api.mjs');
  const { createClient } = await import('@libsql/client');
  const db = createClient({url:'file::memory:'});
  const origin = 'https://billing.test';
  const password = crypto.randomUUID();
  const api = createApi({password, connect: () => db});
  const call = (path, cookie='', method='GET', data) => api(new Request(origin+path, {
    method, headers:{origin, cookie, 'content-type':'application/json'}, body:JSON.stringify(data)
  }));
  const denied = async cookie => {
    for (const r of [await call('/api/workspace',cookie),await call('/api/workspace?since=0',cookie),
      await call('/api/workspace',cookie,'PATCH',{revision:0,changes:{}})]) {
      assert.equal(r.status,401);
      assert.deepEqual(await r.json(),{});
      assert.match(r.headers.get('cache-control'), /no-store/);
    }
  };
  try {
    await denied('');
    const login = await call('/api/session','','POST',{username:'admin',password});
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await call('/api/workspace',cookie)).status,200);
    await db.execute('UPDATE sessions SET expires=0');
    await denied(cookie);
    assert.equal((await db.execute('SELECT revision FROM workspace')).rows[0].revision,0);
  } finally { db.close(); }
});

test('only FY 2026-27 invoices continue from the pre-launch series', async () => {
  const { nextSerial } = await import('../src/numbering.mjs');
  for (const last of [0, 3, 232]) assert.equal(nextSerial('INV', '2026-27', last), 233);
  for (const last of [233, 260, 9999]) assert.equal(nextSerial('INV', '2026-27', last), last + 1);
  for (const fy of ['2025-26', '2027-28', '2028-29']) assert.equal(nextSerial('INV', fy, 0), 1);
  for (const series of ['SO','DC','JO','OB','SDCOUT','SDCIN','PUR','PAY','COL','ST']) {
    assert.equal(nextSerial(series, '2026-27', 0), 1);
    assert.equal(nextSerial(series, '2026-27', 4), 5);
  }
});

test('legacy job receipts stay in kg even with a Nos item master', async () => {
  const { materialBalance, changeJobStatus } = await import('../src/materials.mjs');
  const line = {item:'Blank',u:'Nos',q:2000,weight:1500,scrap:0.25};
  const book = {log:[{id:'legacy',k:'jobs',f:{order:'ABC'},picked:[line]}],
    sources:[{key:'dc',originId:'legacy',k:'delivery',jobLine:0}],used:{dc:1950}};
  const original = structuredClone(book);
  const balance = materialBalance(line,1950);
  assert.equal(balance.remaining,37.5);
  assert.equal(balance.scrap,487.5);
  const [raw] = changeJobStatus(book,'legacy',true).material;
  assert.equal(raw.u,'Kg');
  assert.equal(raw.q,37.5);
  assert.deepEqual(book,original);
});
