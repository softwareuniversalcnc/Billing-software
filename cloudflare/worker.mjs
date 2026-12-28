import { createClient } from '@libsql/client/web';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { loadSnapshot } from '../database/billing.mjs';

const endpoint = 'https://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io';
const cookie = '__Host-cnc_preview';
const lifetime = 1800;
function reply(status, body = {}, value) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (value !== undefined) headers['Set-Cookie'] =
    cookie + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + (value ? lifetime : 0);
  return Response.json(body, {status, headers});
}

export async function preview(request, env, connect = createClient) {
  const { pathname, origin, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  const method = request.method;
  const session = pathname === '/api/session';
  if (!session && pathname !== '/api/workspace') return reply(404);
  if (method !== 'GET' && request.headers.get('origin') !== origin) return reply(403);
  if (!session && method === 'PATCH') return reply(422, {error:'Read-only preview. No changes were saved.'});
  if (method !== 'GET' && !(session && ['POST','DELETE'].includes(method))) return reply(405);
  if (method === 'DELETE') return reply(200, {authenticated:false}, '');
  const { PREVIEW_PASSWORD: password, TURSO_READ_ONLY_TOKEN: authToken } = env;
  if (!authToken || !password || password.length < 16 || !env.LOGIN_LIMIT)
    return reply(503, {error:'setup'});

  const now = Math.floor(Date.now()/1000);
  const mac = value => createHmac('sha256', authToken).update(value).digest();
  const sign = payload => mac(JSON.stringify([origin, password, payload]));
  if (method === 'POST') {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(415);
    const {success} = await env.LOGIN_LIMIT.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'});
    if (!success) return reply(429);
    const input = await request.json().catch(() => null);
    if (input?.username !== 'admin' || typeof input.password !== 'string' ||
        !timingSafeEqual(mac(input.password), mac(password))) return reply(401);
    const payload = (now+lifetime) + '.' + randomBytes(16).toString('hex');
    return reply(200, {authenticated:true}, payload + '.' + sign(payload).toString('hex'));
  }
  const match = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-cnc_preview=((\d{10})\.[a-f0-9]{32})\.([a-f0-9]{64})(?:;|$)/);
  if (!match || Number(match[2]) <= now ||
      !timingSafeEqual(sign(match[1]), Buffer.from(match[3], 'hex'))) return reply(401);
  if (session) return reply(200, {authenticated:true});

  let db;
  try {
    db = connect({url:endpoint, authToken});
    const since = searchParams.get('since');
    if (since !== null) {
      const {rows} = await db.execute('SELECT revision FROM workspace WHERE id=1');
      if (rows.length && String(rows[0].revision) === since)
        return reply(200, {unchanged:true, revision:rows[0].revision});
    }
    const data = await loadSnapshot(db, (query, order = '') => query + ' ' + order);
    return data ? reply(200, data) : reply(503);
  } catch {
    return reply(503);
  } finally {
    db?.close();
  }
}
export default {fetch(request, env) { return preview(request, env); }};
