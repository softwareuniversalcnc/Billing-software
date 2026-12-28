# Universal CNC read-only Cloudflare preview

The staging Worker is universal-cnc-staging.softwareuniversalcnc.workers.dev in account 156eb443435e896f131694a2e4915c26. Deployment is manual and independent of the Netlify build.

Run `npm ci` and `npm run test:staging` on Node 22. Upload .cloudflare/worker.mjs and .cloudflare/assets using the Workers static assets API. Supply _headers as assets.config._headers, exclude it from the manifest, use auto-trailing-slash, bind ASSETS, route /api/* to the Worker first and enable nodejs_compat with compatibility date 2026-12-01. Bind LOGIN_LIMIT as a rate limiter with namespace 1011 and 5 attempts per minute per IP. Preserve secret bindings on updates.

This preview reads the fixed Universal CNC production Turso endpoint. Set TURSO_READ_ONLY_TOKEN to a short-lived database-scoped read-only token and PREVIEW_PASSWORD to a unique generated password of at least 16 characters. Use encrypted Worker secrets for both. Do not use Netlify credentials. No migrations or session writes run. The signed preview cookie expires after 30 minutes. Logout clears it locally. Rotate the preview password to invalidate all outstanding cookies.

Verify real dashboard totals, records, reports and print previews. Use only isolated fixtures for testing writes. Remove both secrets after testing. Verify a separate restorable backup before any production cutover. Never give this preview a write token.
