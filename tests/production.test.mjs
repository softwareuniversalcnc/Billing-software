import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const screens = JSON.parse(await readFile('src/screens.json', 'utf8'));
test('only production routes and public assets are published', async () => {
  assert.equal(new Set(screens.map((s) => s.path)).size, 20);
  const expected = [
    'chevron.svg',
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
