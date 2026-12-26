# Universal CNC billing

The production frontend uses the Universal Automation business name on screen and on documents. Its 19 routes cover Masters, Transactions, Reports and Settings. The original mockups remain available for reference under `mockups/` and are excluded from deployment.

## Build and verify

Use Node 22 and npm. Run `npm ci`, then `npm run build`. Serve `dist/` at the website root. Netlify uses the repository root, the build command and the publish directory in `netlify.toml`.

Run `npm test` for build isolation checks. Run `npm run test:screens` with Chrome installed to exercise desktop and mobile layouts using an isolated test API. The fixture in `tests/` never ships to browsers. The original reference suite remains available via `node tests/workflows.cjs`.

## Integration status

This is the production screen layer. Live use requires an authenticated API and a Turso database. Direct visits check the session first. An absent service keeps the application locked. Do not enter real billing data until the backend and recovery process have been verified.

The frontend expects same-origin endpoints.

- GET /api/session returns 401 to enable sign-in or 200 with `{"authenticated":true}`. POST accepts username and password and establishes an HttpOnly session. DELETE ends it.
- GET /api/workspace returns a revision and data containing items, customers, suppliers, process, log and sources arrays, a used object and company and tax settings.
- PATCH /api/workspace submits a revision and changes. Records and sources use upsert and remove lists. Other changed fields are sent by value. A successful response supplies a new revision. Return 409 on a stale revision.

The server must authenticate every request, validate business rules, assign authoritative numbers and enforce unique numbers per series and financial year atomically. Keep secrets server-side. Before rollout, verify concurrent saves, backup restoration and the real desktop-to-phone workflow.
