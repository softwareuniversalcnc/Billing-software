# Universal CNC Cloudflare deployments

Cloudflare Workers Builds is configured to deploy only the cloudflare-prod branch of softwareuniversalcnc/Billing-software. Keep preview branch builds disabled. The existing Worker is universal-cnc in account 156eb443435e896f131694a2e4915c26. Its production address is https://universal-cnc.softwareuniversalcnc.workers.dev.

Use the repository root and Node 22. Set the build command to `npm run build:cloudflare` and deployment command to `npm run deploy:cloudflare`. Workers Builds sets WORKERS_CI_BRANCH. The deployment script rejects other branches. For local validation run `npm ci`, `npm run build:cloudflare` and `npx cf deploy --prebuilt --dry-run`.

Keep TURSO_AUTH_TOKEN and ADMIN_PASSWORD as runtime secrets in Worker Settings. Never copy them into Git or build variables. Production and Netlify share the same live Turso database. Use only isolated SQLite fixtures for write tests. While Netlify remains connected, include [skip netlify] in the last commit of each Cloudflare push.
