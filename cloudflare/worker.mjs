import { createClient } from '@libsql/client/web';
import { createApi } from '../database/api.mjs';

const database = 'libsql://universal-cnc-prod-softwareuniversalcnc.aws-ap-south-1.turso.io';

export async function billing(request, env, connect = createClient) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (path === '/api/session' && request.method === 'POST' && env.LOGIN_LIMIT) {
    const { success } = await env.LOGIN_LIMIT.limit({key:ip});
    if (!success) return Response.json({}, {status:429, headers:{'Cache-Control':'private, no-store'}});
  }
  const configured = env.TURSO_DATABASE_URL === database && env.TURSO_AUTH_TOKEN;
  let client;
  try {
    // Never share a libSQL HTTP stream or pending promise across Worker requests.
    const api = createApi({
      password: configured ? env.ADMIN_PASSWORD : undefined,
      connect() {
        client = connect({url:database.replace('libsql:', 'https:'), authToken:env.TURSO_AUTH_TOKEN});
        return client;
      },
    });
    return await api(request, {ip});
  } finally {
    client?.close();
  }
}

export default {fetch(request, env) { return billing(request, env); }};
