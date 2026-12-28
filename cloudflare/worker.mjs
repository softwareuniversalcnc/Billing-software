import { createClient } from '@libsql/client/web';
import { createApi } from '../database/api.mjs';

// This entry point is exclusively for the staging Worker.
const stagingDatabase = /^libsql:\/\/universal-cnc-staging-softwareuniversalcnc\.[a-z0-9-]+\.turso\.io$/;

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const url = env.STAGING_TURSO_DATABASE_URL;
    const token = env.STAGING_TURSO_AUTH_TOKEN;
    const password = env.STAGING_ADMIN_PASSWORD;
    let client;
    // Each request owns its own HTTP client and migration promise.
    try {
      const api = createApi({
        password: stagingDatabase.test(url) && token ? password : undefined,
        connect() {
          client = createClient({ url: url.replace('libsql:', 'https:'), authToken: token });
          return client;
        },
      });
      return await api(request, { ip: request.headers.get('CF-Connecting-IP') });
    } finally {
      client?.close();
    }
  },
};
