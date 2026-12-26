import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
const screens = JSON.parse(await readFile('src/screens.json', 'utf8'));
test('only production routes and public assets are published', async () => {
  assert.equal(new Set(screens.map((s) => s.path)).size, 19);
  const expected = [
    'chevron.svg',
    'index.html',
    'session.js',
    'application.css',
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
    assert.deepEqual((await readdir('dist/' + path)).sort(), ['index.html', 'screen.js']);
    const code = await readFile('dist/' + path + '/screen.js', 'utf8');
    assert.doesNotMatch(
      code,
      /sampleBook|sampleMode|mockups|localStorage|sessionStorage|TURSO_|Kaveri Engineering|Vega Motors|practice=|Demo copy/i,
    );
    const html = await readFile('dist/' + path + '/index.html', 'utf8');
    assert.match(html, /form hidden/);
    assert.match(html, /src="\/session.js"/);
  }
});
