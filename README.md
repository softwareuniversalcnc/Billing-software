# Universal CNC billing

Universal Automation uses this single-admin web app to track CNC job work, customer and supplier orders, challans, invoices, payments and reports. Desktop and mobile share one application and one Turso database.

**Start here → [Developer and agent handoff](docs/DEVELOPER-HANDOFF.md)**

- [Run a local workspace with sample data](docs/DEVELOPER-HANDOFF.md#local-workspace)
- [Understand the business workflows](docs/DEVELOPER-HANDOFF.md#business-workflows)
- [Follow a save through the code and database](docs/DEVELOPER-HANDOFF.md#saving-and-storage)
- [Run tests](docs/DEVELOPER-HANDOFF.md#verification) and [release safely](docs/DEVELOPER-HANDOFF.md#release-and-recovery)

## Quick start

Use Node.js 22, npm and Google Chrome. Run these commands from the repository root in a development checkout.

```sh
npm ci
npm test
npm run test:db
```

The tests use disposable fixtures. No cloud credentials are required. A static server for `dist/` alone cannot provide the authenticated API.

## Production

[Cloudflare Workers](https://universal-cnc.softwareuniversalcnc.workers.dev/) deploys from **`cloudflare-prod`** in [softwareuniversalcnc/Billing-software](https://github.com/softwareuniversalcnc/Billing-software). A push can publish immediately. See [Worker configuration](cloudflare/README.md).

Leave the legacy Netlify site and `main` alone. Include `[skip netlify]` in the last commit of each Cloudflare push. Both hosts can access the same live database. Use local fixtures for all practice entries.
