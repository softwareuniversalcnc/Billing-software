# Universal CNC Cloudflare billing Worker

The staging Worker is universal-cnc-staging.softwareuniversalcnc.workers.dev in account 156eb443435e896f131694a2e4915c26. Deployment is manual and independent of the Netlify build.

Run `npm ci` and `npm run test:staging` on Node 22. Upload .cloudflare/worker.mjs and .cloudflare/assets using the Workers static assets API. Supply _headers as assets.config._headers, exclude it from the manifest, use auto-trailing-slash, bind ASSETS, route /api/* to the Worker first and enable nodejs_compat with compatibility date 2026-12-01. Bind LOGIN_LIMIT as a rate limiter with namespace 1011 and 5 attempts per minute per IP. Preserve secret bindings on updates.

This Worker uses the shared billing API with read/write permissions on universal-cnc-prod. Set TURSO_DATABASE_URL to the exact libsql URL pinned in worker.mjs. Set TURSO_AUTH_TOKEN and ADMIN_PASSWORD as encrypted Worker secrets. Keep credentials out of files and Git. Sign-in requires username admin and a password of at least eight characters.

The staging hostname uses the real database once configured. Saved changes affect both deployments. Run automated write tests only with isolated SQLite fixtures using npm run test:staging and npm run test:db.
