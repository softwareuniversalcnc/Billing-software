import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { billing } from './worker.mjs';
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';

const origin = 'https://billing.test';
const credentials = {username:'admin',password:'fake-test-password-only'};
const env = {ADMIN_PASSWORD:credentials.password,TURSO_AUTH_TOKEN:'fake',TURSO_DATABASE_URL:'libsql://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io',LOGIN_LIMIT:{limit:async()=>({success:true})}};
function request(path, method = 'GET', cookie = '', input = credentials) {
  return new Request(origin + '/api/' + path, {
    method, headers:{origin, cookie, 'Content-Type':'application/json'},
    body:['POST','PATCH'].includes(method) ? JSON.stringify(input) : undefined
  });
}

test('Worker login, save, conflict, read on a new connection and sign out', async t => {
  const dir = mkdtempSync('.cloudflare/test-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const connect = ({url}) => {
    assert.equal(url,env.TURSO_DATABASE_URL.replace('libsql:','https:'));
    return createClient({url:'file:'+dir+'/test.sqlite'});
  };
  const run = (...args) => billing(request(...args),env,connect);
  assert.equal((await billing(request('session'),{...env,TURSO_DATABASE_URL:'invalid'},connect)).status,503);
  assert.equal((await run('workspace')).status,401);
  assert.equal((await run('session','POST','',{...credentials,password:'wrong'})).status,401);
  const login = await run('session','POST');
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const input = {revision:0,changes:{co:['Fixture','','','','','','','']}};
  assert.equal((await run('workspace','PATCH','',input)).status,401);
  assert.equal((await run('workspace','PATCH',cookie,input)).status,200);
  assert.equal((await run('workspace','PATCH',cookie,input)).status,409);
  const snapshot = await (await run('workspace','GET',cookie)).json();
  assert.equal(snapshot.data.co[0],'Fixture');
  assert.equal(snapshot.revision,1);
  assert.equal((await run('session','DELETE',cookie)).status,200);
  assert.equal((await run('workspace','GET',cookie)).status,401);
});
test('Worker fails closed before setup without any outbound calls', async () => {
  const script = readFileSync('.cloudflare/worker.mjs', 'utf8');
  assert.doesNotMatch(script,/PREVIEW_PASSWORD|TURSO_READ_ONLY_TOKEN/);
  let calls = 0;
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules:true,script,compatibilityDate:'2026-12-01',compatibilityFlags:['nodejs_compat'],
    outboundService(){calls++; return new Response(null,{status:403});}
  }));
  try {
    for(const [path,method,status] of [['workspace','GET',503],['session','POST',503],['workspace','PATCH',503],['unknown','GET',404]]){
      const r = await mf.dispatchFetch(origin+'/api/'+path,{method,headers:{origin,'Content-Type':'application/json'}});
      assert.equal(r.status,status);
      assert.match(r.headers.get('cache-control'),/no-store/);
    }
    assert.equal(calls,0);
  } finally { await mf.dispose(); }
});
