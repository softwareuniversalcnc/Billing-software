# Universal CNC billing

The production frontend uses the Universal Automation business name on screen and on documents. Its 19 routes cover Masters, Transactions, Reports and Settings. The original mockups remain available for reference under `mockups/` and are excluded from deployment.

## Build and verify

Use Node 22 and npm. Run `npm ci`, then `npm run build`. Serve `dist/` at the website root. Netlify uses the repository root, the build command and the publish directory in `netlify.toml`.

Run `npm test` for build isolation checks. Run `npm run test:screens` with Chrome installed to exercise desktop and mobile layouts using an isolated test API. The fixture in `tests/` never ships to browsers. The original reference suite remains available via `node tests/workflows.cjs`.

## Netlify and Turso setup

Use only the Universal CNC production site. In the production deploy context, set these environment variables with Functions access and redeploy.

- `TURSO_DATABASE_URL` must match the dedicated URL in .env.example.
- `TURSO_AUTH_TOKEN` is a write-capable database token with permission to create tables.
- `ADMIN_PASSWORD` is a unique random password of at least 16 characters. The username is `admin`.

Keep secrets out of Git, static files and preview contexts. Netlify site protection is separate from app sign-in. The first session request creates the schema transactionally. Sign-in establishes a 12-hour HttpOnly cookie. Changing the password and redeploying invalidates previous sessions.

The billing function serves /api/session and /api/workspace. Saves check the workspace revision, document series and linked balances within one write transaction. Stale saves receive HTTP 409. Reload to see changes made on another device. Each page currently loads the complete workspace, so review payload size and plan pagination as history grows.

Run `npm run test:db` with Chrome installed to test the handlers and screens using isolated local libSQL files. No production credentials are required. Before entering real data verify sign-in, save company details, confirm those details on another device, then sign out. Arrange independent backups and test restoration before relying on the database for long-term retention.
