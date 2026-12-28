import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { preview } from './worker.mjs';

const origin = 'https://billing.test';
const credentials = {username:'admin',password:'fake-test-password-only'};
const env = {PREVIEW_PASSWORD:credentials.password,TURSO_READ_ONLY_TOKEN:'fake',LOGIN_LIMIT:{limit:async()=>({success:true})}};
function request(path, method = 'GET', cookie = '', input = credentials) {
  return new Request(origin + '/api/' + path, {
    method, headers:{origin, cookie, 'Content-Type':'application/json'},
    body:method === 'POST' ? JSON.stringify(input) : undefined
  });
}

test('Only an authenticated read can reach the database, and only SELECT is issued', async () => {
  let calls = 0;
  const connect = () => {
    calls++;
    return {
      async batch(queries, mode) {
        assert.equal(mode, 'read');
        assert.equal(queries.length,5);
        for (const q of queries) assert.match(q,/^SELECT [^;]+$/);
        return [{rows:[{revision:42,preferences:'{}'}]}, ...Array(4).fill({rows:[]})];
      },
      async execute(q) {
        assert.equal(q,'SELECT revision FROM workspace WHERE id=1');
        return {rows:[{revision:42}]};
      },
      close(){}
    };
  };
  const run = (...args) => preview(request(...args),env,connect);
  assert.equal((await run('workspace')).status,401);
  assert.equal((await run('session','POST','',{...credentials,password:'wrong'})).status,401);
  const login = await run('session','POST');
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await run('workspace','GET',cookie+'0')).status,401);
  for(const method of ['POST','PUT','PATCH','DELETE'])
    assert.ok([405,422].includes((await run('workspace',method,cookie)).status));
  assert.equal(calls,0);
  assert.equal((await (await run('workspace','GET',cookie)).json()).revision,42);
  assert.equal((await (await run('workspace?since=42','GET',cookie)).json()).unchanged,true);
  assert.equal(calls,2);
  assert.match((await run('session','DELETE',cookie)).headers.get('set-cookie'),/Max-Age=0/);
});
test('Worker fails closed before setup without any outbound calls', async () => {
  const script = readFileSync('.cloudflare/worker.mjs', 'utf8');
  assert.doesNotMatch(script,/INSERT INTO sessions|CREATE TABLE IF NOT EXISTS|UPDATE workspace SET/);
  let calls = 0;
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules:true,script,compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
    outboundService(){calls++; return new Response(null,{status:403});}
  }));
  try {
    for(const [path,method,status] of [['workspace','GET',503],['session','POST',503],['workspace','PATCH',422],['unknown','GET',404]]){
      const r = await mf.dispatchFetch(origin+'/api/'+path,{method,headers:{origin}});
      assert.equal(r.status,status);
      assert.match(r.headers.get('cache-control'),/no-store/);
    }
    assert.equal(calls,0);
  } finally { await mf.dispose(); }
});
