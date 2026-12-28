# Universal CNC staging

The staging Worker is universal-cnc-staging.softwareuniversalcnc.workers.dev in account 156eb443435e896f131694a2e4915c26. Deployment is manual and independent of the Netlify build.

Run `npm ci` and `npm run test:staging` on Node 22. The output is .cloudflare/worker.mjs and .cloudflare/assets. The build excludes the Netlify handler. Upload only these outputs using the Workers static assets API. Supply _headers as assets.config._headers, exclude it from the manifest, use auto-trailing-slash, bind ASSETS, route /api/* to the Worker first and enable nodejs_compat with compatibility date 2026-12-01. Preserve existing secret bindings on updates.

Configure STAGING_TURSO_DATABASE_URL for universal-cnc-staging under softwareuniversalcnc, STAGING_TURSO_AUTH_TOKEN for that database only, and STAGING_ADMIN_PASSWORD for testing only. Use encrypted secrets for the token and password. Never use production credentials. The first configured API request initializes tables in the staging database.

Before cutover, test signed-out access, sign-in, master records, JO to DC to invoice, sales orders, supplier workflows, payments, reports, printing, desktop and mobile synchronization and fiscal-year numbering using synthetic records. Verify the independent production backup and restore separately. Keep the staging Worker isolated from production permanently.
