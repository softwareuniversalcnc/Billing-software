# Universal CNC billing • developer and agent handoff

This guide describes the application on `cloudflare-prod`, including machining and returnable job orders. The business name shown on screens and printed documents is **Universal Automation**. One administrator uses the app across desktop and phone. Two devices can save at nearly the same time.

**First session** · [Local workspace](#local-workspace) · [Code map](#code-map) · [Business workflows](#business-workflows) · [Job order calculations](#job-order-calculations) · [Saving and storage](#saving-and-storage) · [API](#api) · [Printing and reports](#printing-and-reports) · [Verification](#verification) · [Release and recovery](#release-and-recovery)

## Before changing anything

1. Read the current request and repository instructions. Check the working tree and recent changes. Preserve unrelated edits, local mockups and backup work.
2. Confirm the repository is `softwareuniversalcnc/Billing-software`. Only use the dedicated Universal CNC accounts. Never use a developer’s primary account for this project.
3. Work locally until release is requested. The default branch deploys to production. Keep `main`, Netlify settings and its deployment untouched. The two hosts share the live Turso database.
4. Use synthetic records for development. Never put tokens, passwords, cookies, customer exports, database dumps or screenshots of actual bills in Git or chat.
5. If working from a newer revision, check changes since this guide was written. Update this guide with any changed rules, integrations or commands.

```sh
git status --short --branch
git remote -v
git log -5 --oneline
git diff --stat 1f3e5fc..HEAD
```

## Local workspace

Use the existing checkout, Node.js 22, npm and installed Google Chrome. The browser suites request Playwright’s `chrome` channel. Run from the repository root. Use `npm ci` for a fresh install or when the lockfile changes. It replaces the local dependency tree.

```sh
npm ci
npm run build
npm test
```

### Explore the real UI without a cloud account

The following recipe opens Chrome with a synthetic workspace. It uses the real application bundle, API handlers and a temporary file-backed libSQL database. Playwright intercepts requests to `https://billing.test` in this page. There is no DNS or hosts-file configuration. The fixture authenticates a test administrator for you.

After building, start `node -i` in a terminal. Paste the following JavaScript into the Node prompt, one line at a time.

```js
process.argv.push('--database')
const { chromium } = require('playwright')
const browser = await chromium.launch({ channel: 'chrome', headless: false })
const page = await browser.newPage({ viewport: { width: 1280, height: 852 } })
const go = await require('./tests/api-fixture.cjs')(page)
await go('jobs')
```

Use the menus inside that page. To check a narrow layout with the same records, run `await page.setViewportSize({width:393,height:852})`. For touch emulation, start a new session with `isMobile:true, hasTouch:true` in the page options. Run `await page.close()` then `await browser.close()` and `.exit` when finished. The fixture removes the disposable database on page close. Rebuild and reload after source changes.

- The fixture uses [sample records](../mockups/example.js). When adding child documents, use a date on or after the source date. Some samples are dated **24 December 2026**.
- The fixture supplies its own session. Use [login tests](../tests/login.cjs) for authentication and [Worker tests](../cloudflare/staging.test.mjs) for the hosting boundary.
- [Original mockups](../mockups/) are design references. The dashboard preview builder also uses the generated bundle. Its offline save simulation does not prove database behavior.
- No production credential belongs in this walkthrough. A local server that serves only `dist/` will encounter missing API endpoints.

## Code map

| To change | Start here | Also check |
| --- | --- | --- |
| Routes, titles, menu order | [screens.json](../src/screens.json) | [build script](../scripts/build.mjs), [navigation](../src/navigation.js), [app shell](../src/index.html) |
| Login, logout, recovery on reload | [session.js](../src/session.js), [public styles](../public/styles.css) | [API](../database/api.mjs), [Worker](../cloudflare/worker.mjs) |
| Masters, transaction forms, numbering, tax | [workspace.js](../src/workspace.js) | [actions](../src/actions.js), [limits](../src/limits.js), [numbering](../src/numbering.mjs) |
| Pending rows, Add/Remove, DC selection | [documents.js](../src/documents.js) | [filters](../src/filters.js), [standalone material](../src/unused-material.js) |
| Job order calculations and closure | [materials.mjs](../src/materials.mjs), [job-status.js](../src/job-status.js) | [corrections](../src/job-update.mjs), [server validation](../database/billing.mjs) |
| Save, refresh and drafts | [records.js](../src/records.js), [screen-state.js](../src/screen-state.js) | [drafts](../src/drafts.js), [navigation](../src/navigation.js) |
| Overview, registers, company details | [dashboard](../src/dashboard.js), [reports](../src/reports.js), [settings](../src/settings.js) | Filters, exports, print preview and pending balances |
| Desktop and mobile | [workspace.css](../src/workspace.css), [documents.css](../src/documents.css), [responsive.js](../src/responsive.js) | [responsive.css](../src/responsive.css), [typography](../src/typography.css), [industrial theme](../src/industrial.css) |
| A4, PDF and cheque | [print layout](../src/print-layout.js), [printing](../src/printing.js) | [print styles](../src/print-layout.css), [cheques](../src/cheque.js), [alignment](../src/print-settings.js) |
| Database structure | [migration 001](../database/migrations/001.mjs) | [billing transactions](../database/billing.mjs), [API](../database/api.mjs) |

### Build and browser lifecycle

1. `npm run build` recreates `dist/`, copies `public/` and emits a page per route, plus the login shell, session script and combined JS/CSS. Edit the sources. Generated files are replaceable.
2. The build constructs JavaScript by **concatenating files in order**. It strips selected ES module exports and wraps most UI files inside `mountScreen(k, signal)`. Variables such as `d`, `k`, `src`, `lines` and `picked` share that scope. New imports or global names can break the assembled script. Check the build script before moving functions.
3. The session bootstrap checks access and obtains the workspace. Navigation switches screens in memory, aborts the previous screen’s lifetime and restores the relevant draft. Use the existing `listen` helper or abort signal for listeners. Clean up timers and ignore late responses from unmounted screens.
4. The dashboard checks the revision every ten seconds while visible. Navigation, connection recovery, returning to the tab and same-origin save notifications also trigger checks. Cross-device updates depend on server reads. Review changed source quantities before saving an active draft.
5. Drafts use tab-scoped `sessionStorage` keyed by route. Saving or clearing removes that draft. Signing out clears that tab’s drafts. Closing a tab can lose unfinished work. Drafts do not reserve numbers, quantities or balances.

The mobile layout activates at 700 px or below and in short coarse-pointer landscape windows up to 930 × 500. It uses a top selector, step navigation and bottom tabs. Desktop uses separate scrolling for the sidebar and content. For new table columns, check the mobile card labels derived from headings, numeric input modes, validation warnings and keyboard access. Escape user-entered text before inserting HTML.

## Business workflows

### Setup and navigation

Start in `/settings/` for company and bank information. Use Masters to add customers, suppliers, processes and items. Sales orders need a **Sales item**. Machining job orders use **Labour charge** items. Trays, sacks and similar goods use **Returnable items** on a separate job order. Add opening balances for existing customer receivables or supplier payables. The signed-in landing page is `/dashboard/`. Reports are under `/reports/`.

| Internal key | Route | Series | Effect of saving |
| --- | --- | --- | --- |
| `items` | `/items/` | IT | Item category, master unit, HSN codes, rate and stable item number |
| `customers`, `suppliers` | `/customers/`, `/suppliers/` | — | Parties and contact details |
| `process` | `/processes/` | — | Machining operations |
| `opening` | `/opening-balances/` | OB | Customer collection or supplier payment balance |
| `orders` | `/sales-orders/` | SO | Customer purchase order lines available for billing |
| `sales` | `/sales-invoice/` | INV | Consumes selected SO quantities and creates a customer receivable. Manual lines without PO are allowed |
| `jobs` | `/job-orders/` | JO | Machining receipts or a separate receipt of returnable items |
| `delivery` | `/delivery-challan/` | DC | Consumes finished pieces and opens labour invoicing. Separate unused-material mode is described below |
| `returns` | `/material-scrap-return/` | DC | Records returns of scrap, unmachined material and returnable items |
| `invoice` | `/invoice-against-dc/` | INV | Bills complete selected DCs and creates a customer receivable |
| `out` | `/supplier-dc-out/` | SDCOUT | Tracks material sent for processing and its declared value |
| `incoming` | `/supplier-dc-in/` | SDCIN | Receives against outward quantities, records supplier labour and creates a payable |
| `purchase` | `/purchase-entry/` | PUR | Records a supplier bill and creates a payable |
| `collection` | `/collections/` | COL | Allocates customer receipts against open amounts |
| `payment` | `/payments/` | PAY | Allocates supplier payments, optionally prints a cheque |
| `store` | `/stock-movements/` | ST | Records a stock issue or receipt independently of job fulfilment |

### What links to what

```mermaid
flowchart LR
  SO[Sales order] --> Sales[Sales bill]
  Sales --> Col[Collections]
  JO[Job order] --> DC[Finished delivery DC]
  DC --> LC[Invoice against DC]
  LC --> Col
  JO --> Ret[Material and scrap return]
  DC -. delivered pieces determine scrap .-> Ret
  Out[Supplier DC Out] --> In[Supplier DC In]
  In --> Pay[Payments]
  Pur[Purchase entry] --> Pay
```

- A pending quantity means the balance on the order. It makes no claim about physical stock. An operator can add a partial quantity, revise it in place, then save. For an SO of 1,000 with 300 previously billed, entering 200 previews 500 remaining. Only a successful save consumes 200.
- A job can have multiple lines and DCs. One labour invoice can include DCs across several jobs for the same customer. Include every pending line of each chosen DC at its full quantity. There is no separate direct labour invoice.
- A supplier DC Out for 400 pieces at ₹50 declares ₹20,000 of material. Receiving 20 at ₹10 labour creates a ₹200 payable. A ₹100 payment leaves ₹100 labour due. The ₹20,000 material value remains intact.
- Collections reduce customer receivables. Payments reduce supplier payables. In the ledger, a debit balance generally means the customer owes the business, and a credit balance generally means the business owes the supplier. A ₹100 payment against ₹200 Cr leaves ₹100 Cr.

## Job order calculations

The company assigns the internal JO number. Enter the customer’s order number and reference separately. Both fields must be filled in the UI. When no separate reference exists, use the customer’s order number. The API also falls back to the order for a blank reference.

### Returnable items

1. Create the item under **Masters → Items → Returnable items**. The unit is Nos. Set a positive price per piece in rupees with up to two decimal places. For older unpriced items, set this before recording another return.
2. Choose **Returnable items** as the receipt type in Job orders. Select the item and enter a positive whole quantity. Multiple returnable lines can share one JO. Use a separate JO for any machining work. The form and API enforce the separation.
3. Each line stores `rawUnit = RETURNABLE` with `receivedNos = q`. [returnableSource](../src/materials.mjs) produces exactly one source with target `returns` per line. No process, scrap, finished delivery, invoice or payment is generated. No schema migration is needed.
4. Saving a new returnable JO opens **Material & scrap return**. Each JO line snapshots the master rate in integer paise (`materialPaise`). Each DC stores that rate, falling back to the current master for legacy sources without a price. The printout sums only the quantities on this DC multiplied by their rates. A batch of 50 at ₹100 prints ₹5,000. Labour and ledger values stay zero. The source key identifies the JO line. With 150 trays received and 50 returned, 100 are pending. After the last 100 are returned the line disappears from the pending list and shows Completed in the report. There is no manual closure step. Corrections must preserve earlier returns.
5. **Job order material status** groups by saved JO ID, even when two orders share a reference. It shows receipt details, delivery DCs, calculated scrap, unmachined balances and return DCs in that order. Returnable JOs only show their receipt and return history. The table, Excel export and report printout share the same row model.

Run `node tests/returnables.cjs --database` after building to exercise both kinds of orders with a shared reference, partial returns, quantity limits, rejected mixed submissions and report ordering.

### Machining receipts

**Choose the raw unit per line.** A machining job can mix KG and NOS. The saved line keeps its unit during corrections. A historical line without `rawUnit` always follows KG rules, even when the item master says Nos. Never infer the receipt mode from `u`. Changing the item master must not convert old jobs.

| Rule | KG | NOS |
| --- | --- | --- |
| Received | `weight` in kg | `receivedNos` whole pieces, `weight = 0` |
| Planned output `q` | Operator enters whole pieces | Read-only, equals received count |
| Raw consumed for D delivered pieces | `weight × D / q` kg | D Nos |
| Raw left on closure | Received weight minus cumulative raw consumed | Received count minus D |
| Scrap generated | D × `scrap` kg per piece | Same kg calculation |
| Material value on DC | `raw / q` per piece | Same value calculation |
| Labour invoiced | Delivered quantity × labour rate | Same value calculation |

For KG the estimated scrap per piece must be below raw weight per piece. Do not compare a NOS count with kilograms. Compute raw usage from cumulative deliveries to avoid drift across batches. Keep scrap in kg, even when returning raw pieces. The business tracks unused raw material only. There is no machined-reject category.

### Worked acceptance cases

| Input | Expected result |
| --- | --- |
| 1,500 kg, 2,000 planned, 0.25 kg scrap per piece. Deliver 1,000 then 950 | Raw used 1,462.5 kg, raw left 37.5 kg, scrap 487.5 kg. If 100 kg scrap already returned, 387.5 kg remains |
| 1,000 Nos, 0.05 kg scrap per piece. Deliver 400, 350 and 220 | 970 invoiceable pieces, 30 Nos unused and 48.5 kg scrap. Returning 10 kg earlier leaves 38.5 kg |
| Deliver all 1,000 Nos, no scrap returned | Zero unfinished pieces, 50 kg scrap pending. Finishing deliveries does not settle scrap |
| Try 501 after delivering 1,000 of 1,500 | Reject the quantity. The remaining allowance is 500 |
| Return 10 Nos unused, 25 kg unused and 20 kg scrap together | Print 10 Nos and 45 kg separately. Never add pieces to weights |

### Machining state transitions

1. Saving a machining JO creates delivery and scrap sources per line. While open, scrap can be returned only up to the amount generated by saved deliveries, less previous scrap returns. The database’s planned scrap capacity alone is insufficient for this check.
2. In **Delivery challan**, save or clear the current draft before clicking **Close JO** on the relevant order. Closure applies to all its lines. Review the amounts, including prior returns.
3. Closing stops more deliveries. It creates a return source for each positive unused balance. The job’s existing DCs remain invoiceable. Material and scrap can be returned together or separately over time.
4. Reopening removes pending unused sources. Once any unmachined material has been returned, reopening is blocked. An open job can be corrected within its existing line structure.
5. The separate **DC without JO** action handles standalone unused material by weight. It has its own customer and DC number. It does not consume a job or create a labour invoice. Use the linked return path for residual material belonging to a job.

### Corrections and historical records

[Job update planning](../src/job-update.mjs) follows stable source keys from the JO through DC lines and invoices. The browser previews affected records. The server recomputes the plan within its write transaction. A reprint reads the current saved document. An already downloaded PDF cannot update.

Keep the number and order of job lines, the financial year and the unit of each line. Do not change the customer of a job with linked transactions or reduce quantities below recorded use. Already returned scrap, existing collections and manual invoice adjustments can block a correction. Correct the cause rather than bypassing the check. Only unconsumed sales orders can be edited through the sales-order correction path.

## Saving and storage

### Trace one delivery

1. [workspace.js](../src/workspace.js) calls `materialBook(d)`, filters the customer and subtracts usage. [documents.js](../src/documents.js) renders the rows. `draft()` builds `picked` from added quantities. A filter must not silently remove selected lines.
2. `save()` runs UI checks, builds a document and calls `persist()`. The browser sends the workspace revision and changes. A draft ID, document display number and source key serve different purposes.
3. [billing.mjs](../database/billing.mjs) opens a write transaction, checks the revision, resolves master data, recomputes dates, series and available balances, and validates the links, rates and totals. It requires one to 250 lines per document.
4. Each saved delivery line consumes a JO source. Its new invoice source carries the labour rate, DC identity, job identity and line link. The delivery document’s own material value is distinct from the labour charge.
5. The server writes the document, lines, generated sources, workspace revision and audit entry atomically. On success the client reconciles canonical records, clears the saved draft and notifies other tabs. On uncertainty, check Saved records before retrying.

### Persistent model

The schema is in [001.mjs](../database/migrations/001.mjs). SQLite columns enforce keys, dates, scaled values and links. JSON keeps the form and historical display details. A change to a line can affect both representations.

| Table or view | Responsibility |
| --- | --- |
| `schema_migrations` | Applied schema versions. The API calls `migrate()` during initialization |
| `workspace` | One row, ID 1, with global revision and JSON preferences including company details |
| `masters` | Party, process and item rows, unique by kind and case-insensitive name |
| `documents` | Stable text ID, kind, party FK, date, FY, series, serial, total in paise and header JSON |
| `document_lines` | Document ID and position, optional source key and item FK, scaled quantity, amount and detail JSON |
| `sources` | Unique key, producing document and optional line position, consuming document kind, original capacity and detail |
| `balances` | View subtracting the sum of consuming line quantities from each source capacity |
| `audit_log` | Revision, action, optional document ID and timestamp. It lacks full before/after images |
| `sessions`, `login_limits` | Expiring session hashes and login attempt buckets |

```mermaid
erDiagram
  MASTERS o|--o{ DOCUMENTS : party
  MASTERS o|--o{ DOCUMENT_LINES : item
  DOCUMENTS ||--|{ DOCUMENT_LINES : contains
  DOCUMENTS ||--o{ SOURCES : produces
  DOCUMENT_LINES o|--o{ SOURCES : originates
  SOURCES o|--o{ DOCUMENT_LINES : consumed_by
```

A source can be document-level, for example a collection balance, or line-level, for example an SO quantity. The `enforce_balance` insert trigger checks target kind, party, date, remaining quantity and full invoice-line usage. Application checks also enforce whole DC selection, delivery-derived scrap caps and closed-job rules. Keep both layers.

**Units and identity**

- Currency columns ending in `_paise` use rupees × 100. Quantity and capacity columns ending in `_micro` use logical units × 1,000,000. A cash source’s quantity represents rupees. Its internal unit label is not a physical count.
- `d.log` is the document list. A document has `k` (kind), `f` (form fields), `picked` (lines), `sub`, `total`, optional `tax`, and party/company snapshots. On a line, `q` is quantity, `r` is rate and `u` is the item unit. JO `raw` is **monetary material value**, distinct from `weight`.
- `d.sources` contains generated links. `d.used[key]` tracks consumed quantity. Match by key and `originId`, with `jobLine` or `dcLine` where relevant. Multiple years can reuse a display number.
- Master rows are positional arrays. Items use name, category, unit, labour/item HSN, material HSN, rate and item number. Parties use name, address, GST number, phone, email and vendor code. Process rows hold a name. Company `co` uses address, phone, email, GSTIN, bank, branch, account and IFSC. Preserve these positions when adding fields.

### Financial year and totals

The document date determines the April–March FY. The database enforces unique `(fy, series, serial)`. Display serials have a minimum width of four digits with no cutoff at 1,000 or 9,999. Both invoice kinds use INV. Delivery and material returns share DC. The [numbering helper](../src/numbering.mjs) reserves the first 232 INV numbers **only for FY 2026–27**. The first new invoice for that FY is at least INV-0233. An empty series on 1 April 2027 starts at 0001. Keep the client and server prefix maps synchronized.

For taxable bills, compute the taxable amount, separate CGST/SGST/IGST amounts and inclusive total. Preserve manual overrides. Only purchases allow percentage discounts after tax and supplier rounding adjustments. Customer invoices round once to the nearest rupee, with 50 paise rounding up. For example ₹100.49 becomes ₹100 with −₹0.49, and ₹100.50 becomes ₹101 with +₹0.50. Recheck browser, API, JO correction logic and print totals together.

## API

[Worker entry](../cloudflare/worker.mjs) serves assets and routes `/api/*` to [createApi](../database/api.mjs). It creates and closes a libSQL client per Worker request. Keep credentials on the server. The public page shell can load without authentication. The workspace requires an active session.

| Method and path | Contract |
| --- | --- |
| POST `/api/session` | JSON username `admin` and password. Success issues a seven-day Secure, HttpOnly, SameSite=Strict cookie |
| GET `/api/session` | Tests the current session. Signed-out response is 401 |
| DELETE `/api/session` | Removes the current session and expires its cookie |
| GET `/api/workspace` | Returns `{revision, data}` for the authenticated account |
| GET `/api/workspace?since=N` | Same revision returns `{unchanged:true, revision}`. A different revision returns the full workspace |
| PATCH `/api/workspace` | JSON `{revision, changes}`. One primary operation per transaction. Success returns the next revision and operation-specific results |

Example shape for a closure in a disposable fixture. Use the saved internal ID.

```json
{
  "revision": 12,
  "changes": {
    "jobStatus": { "id": "example-internal-job-id", "close": true }
  }
}
```

Other operations include `changes.log.upsert` containing one document, `changes.co` with eight strings or **the complete array** for one master kind. Omitting existing master rows requests their removal. Document deletion through this endpoint is rejected. The server derives source balances from persisted records.

Non-GET requests require matching Origin. POST and PATCH require JSON. The Worker has an IP login limit and the database also tracks attempts. The administrator password participates in session key derivation, so rotating it invalidates old sessions. Never log session cookies or request bodies.

| Symptom | First checks |
| --- | --- |
| 401 or login loop | Check the active host, session expiry and password rotation. Sign in again on that host |
| 403 / 415 | Verify same-origin routing and JSON content type |
| 409 | Stale revision, changed sequence or busy database. Refresh and recheck saved records and pending quantities |
| 422 | Read the returned validation message. Check the source, date, unit, quantity, rate and prior allocations |
| 429 | Stop retries and let the login rate-limit window expire |
| 503 or setup message | Check Worker runtime bindings, expected database URL, token access and service health. A static-only local server lacks the API |
| Save timed out | Check Saved records and source balances before resubmitting. A lost response can follow a committed transaction |
| Newly created DC missing | Check the same customer, dates, filters, an earlier invoice, standalone mode and saved status. Refresh pending rows. Check the source key and workspace revision locally |

## Printing and reports

**Printing.** Sales bills, labour invoices against DC, finished/standalone delivery challans, material and scrap returns and supplier DC Out use the A4 trade template. Check header labels, column widths, body cells, continuation rows, pagination and totals together. The sales bill omits Process on paper and PDF. Sales orders and sales bills no longer ask for a process. Preserve historical process values on existing records. Manual sales bill drafts now store item, quantity and rate. When restoring older drafts, skip the process in the second position. Use the same output for current previews and saved-document reprints.

- Original, Duplicate and Triplicate can be selected independently. Check page numbering within each copy, signature space and PDF page count. Use one copy in the printer dialog when the preview already includes all desired sets.
- Labour printing groups by customer reference, falling back to order details for older records. Three JOs with one reference and four DCs each should show one reference and all 12 DC numbers. Different charges retain their breakdown. Grouping must not merge the underlying ledger lines.
- Cheque payments use a separate template. The current preset targets a detached Indian Bank leaf, 203.2 × 93.13 mm, landscape, 100% scale. Disable margins, headers and footers. Check a plain-paper trial before using a cheque. Only alignment offsets are saved locally by the cheque tool.
- Client-side libraries under `public/vendor/` support PDF generation and spreadsheet packaging. Preserve their licence files. Check PDF downloads and native sharing on a supported device when changing export logic.

**Reports.** Open `/reports/` with the relevant hash. Dates and account or status filters narrow the report. Search narrows displayed results. Reconcile with source documents before treating a filtered subset as a closing balance.

| Hash | Meaning |
| --- | --- |
| `#ledger` | Detailed opening, debit, credit and running balances. Customer and supplier totals have different directions |
| `#bills` | Sales bills, labour invoices and supplier DC Out. Supplier settlements follow DC In labour charges. Shared receipt payments are apportioned by line value with cumulative paise rounding |
| `#sales`, `#purchase` | Customer invoice and supplier purchase registers |
| `#jobs` | Finished pieces, scrap and unmachined material, plus linked movements |
| `#supplier`, `#orders` | Supplier outward/receipt quantities and customer ordered/billed quantities |

## Verification

Run suites sequentially from the root. Several commands recreate the same output directory. Do not point tests at a deployed host.

| Command | What it verifies |
| --- | --- |
| `npm test` | Rebuild, isolation of production assets, session/API checks and legacy KG compatibility |
| `npm run test:screens` | Access, login, navigation, refresh, draft recovery, UI workflows and limits using intercepted requests |
| `npm run test:db` | Real handlers with local libSQL, linked transactions, concurrency, dashboard, job lifecycles and mixed KG/NOS printing |
| `npm run test:print` | Trade documents, grouped references, long invoices, copies, PDF output and cheque reprints |
| `node tests/pending-layout.cjs` | After a build, check five empty-list actions and their destinations at five widths |
| `npm run build:cloudflare` | Production tests, Worker build and local Worker tests, then prebuilt deployment output. It does not publish |

For a focused job regression after building, run `node tests/materials.cjs --database` and `node tests/mixed-jobs.cjs --database`. For print artifacts, create an empty local directory outside version control and set `PRINT_REVIEW` to its path for `npm run test:print`. Use sample records only.

### Manual review before release

1. Check desktop at 1280 px, tablet around 768–1024 px, iPhone 15 at 393 × 852 and Galaxy A55 at 384 × 832. Browser emulation does not verify physical printers, mobile keyboards or the native share sheet.
2. Check an empty list, long item and party names, over-limit inputs, Add/Remove, changing quantities, filters, clearing filters and saved records. Confirm buttons remain reachable while scrolling and the bottom bar leaves room for the last controls.
3. Try both worked jobs. Refresh an unfinished form. Check the restored unit, whole-number validation, remaining stock, partial scrap returns, closure, invoicing and report figures.
4. Reopen a saved document and inspect A4, multiple copies and the exported PDF. Confirm that corrections appear on reprints and that opening a preview never saves a second document.
5. For server changes, include a stale save, a rejected over-limit save and a fresh read of unrelated old records. Check that failed writes do not change the revision.

## Release and recovery

### Publish only when authorized

1. Verify the branch, remote, diff and uncommitted files. Run applicable tests and `git diff --check`. Stage only the intended paths. Review `git diff --cached`, especially for secrets and generated artifacts.
2. Confirm the Universal CNC Worker `universal-cnc` and branch `cloudflare-prod` in [deployment configuration](../cloudflare/README.md). The production URL is [universal-cnc.softwareuniversalcnc.workers.dev](https://universal-cnc.softwareuniversalcnc.workers.dev/). Do not deploy via another account or branch.
3. Include `[skip netlify]` in the final commit message. Push the reviewed commit to `cloudflare-prod` without force. Workers Builds runs `npm run build:cloudflare` then `npm run deploy:cloudflare`. The branch guard checks `WORKERS_CI_BRANCH`. The scripts named staging run local build checks.
4. Match the Git commit SHA to a successful Cloudflare build. Check the live JS/CSS against the tested assets, load the affected pages and expect 401 from a signed-out session request. A public page returning 200 does not prove authenticated persistence. Keep write tests on fixtures.
5. Record the commit, checks, exceptions and anything requiring real hardware. Leave unrelated changes alone.

[Worker output configuration](../cloudflare/output.mjs) defines the asset binding, login limit and dedicated database URL. [Worker build](../cloudflare/build.mjs) reads the four static headers from `netlify.toml`. Removing that legacy file breaks Cloudflare packaging. Runtime secrets are `TURSO_AUTH_TOKEN` and `ADMIN_PASSWORD` (minimum eight characters). Never embed them in static code. The URL is checked against the dedicated database in the Worker. Changing hosts does not isolate production data.

### Rollback and data safety

- For a code regression, identify the last good Worker and affected release. With release authorization, revert the specific commit on the production branch, test and publish the revert using the same skip marker. Check compatibility with records created since that version. In particular, pre-NOS code cannot safely process NOS jobs.
- Code rollback leaves database changes in place. Never use the old Netlify UI as an automatic fallback. If new writes might corrupt balances, stop further entry and coordinate with the administrator.
- Before changing the schema, verify a recent independent backup and restore it to an isolated database. Compare master and document counts, recent IDs, revisions, sample balances and reprints. Confirm that recovery excludes reusable sessions. Protect and restrict any real backup. Never restore over live data as a test.
- The repository does not establish that an external backup schedule is active. Confirm its location, last successful run and last tested restore with the owner. Audit rows, browser drafts and printed PDFs cannot reconstruct all transactions.
- Version 1 migration returns early when already applied. For a new schema change, add an explicit ordered upgrade path for existing databases and fresh installs. Test both. Preserve historical JSON defaults and use stable links. Avoid rewriting unrelated records.

### Handoff for the next change

Provide the next developer with the task, relevant routes, expected calculations, sample case, changed files, tests run, deployment status and outstanding risks. Include the internal document relationship needed to reproduce a bug using synthetic data. Never include production secrets or identifiable customer records.
