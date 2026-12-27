# Universal CNC billing

The production frontend uses the Universal Automation business name on screen and on documents. Its 20 routes cover Dashboard, Masters, Transactions, Reports and Settings. The original mockups remain available for reference under `mockups/` and are excluded from deployment.

## Build and verify

Use Node 22 and npm. Run `npm ci`, then `npm run build`. Serve `dist/` at the website root. Netlify uses the repository root, the build command and the publish directory in `netlify.toml`.

Run `npm test` for build isolation checks. Run `npm run test:screens` with Chrome installed to exercise desktop and mobile layouts using an isolated test API. The fixture in `tests/` never ships to browsers. The original reference suite remains available via `node tests/workflows.cjs`.

## Netlify and Turso setup

Use only the Universal CNC production site. In the production deploy context, set these environment variables with Functions access and redeploy.

- `TURSO_DATABASE_URL` must match the dedicated URL in .env.example.
- `TURSO_AUTH_TOKEN` is a write-capable database token with permission to create tables.
- `ADMIN_PASSWORD` is a unique random password of at least 8 characters. The username is `admin`.

Keep secrets out of Git, static files and preview contexts. Netlify site protection is separate from app sign-in. The first session request creates the schema transactionally. Sign-in establishes a seven-day HttpOnly cookie. Changing the password and redeploying invalidates previous sessions.

The billing function serves /api/session and /api/workspace. Saves check the workspace revision, document series and linked balances within one write transaction. Stale saves receive HTTP 409. Direct visits load the authenticated workspace. Switching menus reuses the in-memory records immediately. The app checks the revision when switching menus or returning to a hidden tab. The signed-in landing page at /dashboard/ checks the revision every 10 seconds while visible, on reconnect and when another tab signals a save. Hidden tabs pause checks. If the connection fails, the dashboard keeps the last loaded figures and offers Retry. A changed revision fetches the latest workspace. An active draft stays in place until the user reviews the changes. Pending lists and reports also have manual refresh buttons.

Run `npm run test:db` with Chrome installed to test the handlers and screens using isolated local libSQL files. No production credentials are required. Before entering real data verify sign-in, save company details, confirm those details on another device, then sign out. Arrange independent backups and test restoration before relying on the database for long-term retention.

## Draft recovery

The browser stores one unfinished entry per screen in the current tab. Refreshing or returning to that screen restores its draft after authentication. A successful save or Clear removes the current draft. Signing out clears all drafts in that tab. Closing the tab can lose unfinished entries. Drafts never reserve numbers or quantities and do not sync across devices. Review restored quantities if another device changed the records.

Open Settings to see when the authenticated Turso read succeeded. To check persistence, save a real company detail and verify it from a different signed-in device. No test invoice is necessary.
