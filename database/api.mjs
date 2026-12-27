import { createClient } from '@libsql/client/web';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { migrate } from './migrations/001.mjs';
import { readWorkspace, saveWorkspace, Invalid, Conflict } from './billing.mjs';
const digest = (value) => createHash('sha256').update(value).digest();
const hash = (value) => digest(value).toString('hex');
const sessionSeconds = 7 * 24 * 60 * 60;
const cookieName = '__Host-ua_session';
const reply = (status, data = {}, cookie) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(cookie
        ? {
            'Set-Cookie':
              cookieName +
              '=' +
              cookie +
              '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
              (cookie === 'expired' ? 0 : sessionSeconds),
          }
        : {}),
    },
  });
export function createApi({ connect, password }) {
  let ready;
  return async function api(request, context = {}) {
    const { pathname, origin, searchParams } = new URL(request.url);
    const session = pathname === '/api/session';
    const method = request.method;
    if (!session && pathname !== '/api/workspace') return reply(404);
    if (!(session ? ['GET', 'POST', 'DELETE'] : ['GET', 'PATCH']).includes(method)) return reply(405);
    if (method !== 'GET' && request.headers.get('origin') !== origin) return reply(403);
    if (
      ['PATCH', 'POST'].includes(method) &&
      !request.headers.get('content-type')?.startsWith('application/json')
    )
      return reply(415);
    if (!password || password.length < 8) return reply(503, { error: 'setup' });
    try {
      ready ??= Promise.resolve()
        .then(async () => {
          const db = connect();
          await migrate(db);
          return db;
        })
        .catch((err) => {
          ready = null;
          throw err;
        });
      const db = await ready;
      const now = Math.floor(Date.now() / 1000);
      const token = request.headers
        .get('cookie')
        ?.match(/(?:^|;\s*)__Host-ua_session=([a-f0-9]{64})(?:;|$)/)?.[1];
      const key = (t) => hash(t + ':' + password);
      if (method === 'DELETE') {
        if (token) await db.execute({ sql: 'DELETE FROM sessions WHERE token_hash=?', args: [key(token)] });
        return reply(200, { authenticated: false }, 'expired');
      }
      if (method === 'POST') {
        const { username, password: attempt } = await request.json();
        const bucket = hash(String(context.ip || 'local') + ':' + Math.floor(now / 600));
        const tries = await db.execute({
          sql: 'INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts',
          args: [bucket, now + 600],
        });
        if (tries.rows[0].attempts > 10) return reply(429);
        if (
          typeof attempt !== 'string' ||
          !timingSafeEqual(digest(attempt), digest(password)) ||
          username !== 'admin'
        )
          return reply(401);
        const fresh = randomBytes(32).toString('hex');
        await db.batch(
          [
            { sql: 'DELETE FROM sessions WHERE expires<=?', args: [now] },
            { sql: 'DELETE FROM login_limits WHERE expires<=? OR bucket=?', args: [now, bucket] },
            { sql: 'INSERT INTO sessions VALUES(?,?)', args: [key(fresh), now + sessionSeconds] },
          ],
          'write',
        );
        return reply(200, { authenticated: true }, fresh);
      }
      if (!token) return reply(401);
      if (!session && method === 'GET') {
        const since = searchParams.get('since');
        if (since !== null) {
          const state = await db.execute({
            sql: 'SELECT revision FROM workspace WHERE id=1 AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=? AND expires>?)',
            args: [key(token), now],
          });
          if (!state.rows.length) return reply(401);
          if (String(state.rows[0].revision) === since) return reply(200, { unchanged: true, revision: state.rows[0].revision });
        }
        const workspace = await readWorkspace(db, key(token), now);
        return workspace ? reply(200, workspace) : reply(401);
      }
      if (
        !(
          await db.execute({
            sql: 'SELECT 1 FROM sessions WHERE token_hash=? AND expires>?',
            args: [key(token), now],
          })
        ).rows.length
      )
        return reply(401);
      if (session) return reply(200, { authenticated: true });
      return reply(200, await saveWorkspace(db, await request.json()));
    } catch (e) {
      if (e instanceof Invalid) return reply(422, { error: e.message });
      if (e instanceof Conflict || e.code === 'SQLITE_BUSY') return reply(409);
      if (e instanceof SyntaxError) return reply(400);
      if (String(e.code).includes('CONSTRAINT'))
        return reply(422, { error: 'Check for duplicate numbers or linked records.' });
      console.error('Billing service failure', e.name, e.code);
      return reply(503);
    }
  };
}
export const handle = createApi({
  password: process.env.ADMIN_PASSWORD,
  connect() {
    const url = process.env.TURSO_DATABASE_URL,
      authToken = process.env.TURSO_AUTH_TOKEN;
    if (
      url !== 'libsql://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io' ||
      !authToken ||
      ['deploy-preview', 'branch-deploy'].includes(process.env.CONTEXT)
    )
      throw Error('Configuration unavailable');
    return createClient({ url, authToken });
  },
});
