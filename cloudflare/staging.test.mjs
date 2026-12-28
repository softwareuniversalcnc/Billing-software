import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

test('Staging excludes the production handler and fails closed without staging credentials', async () => {
  const script = readFileSync('.cloudflare/worker.mjs', 'utf8');
  assert.doesNotMatch(script, /universal-cnc-prod/);
  const origin = 'https://billing.test';
  let calls = 0;
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script, compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    outboundService() { calls++; return new Response(null,{status:403}); },
    bindings: {
      STAGING_ADMIN_PASSWORD: 'test-only',
      STAGING_TURSO_AUTH_TOKEN: 'invalid',
      STAGING_TURSO_DATABASE_URL: 'libsql://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io'
    }
  }));
  try {
    for (const [method, path, status] of [
      ['GET','session',503],['POST','session',503],['GET','workspace',503],
      ['PATCH','workspace',503],['GET','unknown',404]
    ]) {
      const response = await mf.dispatchFetch(origin + '/api/' + path, {
        method, headers: { origin, 'Content-Type': 'application/json' }
      });
      assert.equal(response.status, status);
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.equal(response.headers.get('set-cookie'),null);
    }
    assert.equal(calls,0);
  } finally { await mf.dispose(); }
});
