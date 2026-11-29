# Developer notes

Node.js **22.13+** (built-in `node:sqlite`), Express 4, server-rendered EJS. No database server, no `.env` required.

## Run
```
npm install --omit=dev
npm start          # http://localhost:3000, opens the first-run /setup screen
npm test           # unit tests + end-to-end test on a throw-away database (needs `npm install` incl. dev deps)
```
Non-technical users use `START_WEBSITE_double_click_me.bat` (Windows) or `START_WEBSITE_mac_or_linux.command`.

## Muscle Mania feature additions

`schema.sql` adds `workout_assignments`, `progress_entries`, `referrals`, and `member_notifications`. Existing databases receive non-destructive profile columns and a notification de-duplication index. `/account` is the member dashboard; admin tabs include Members, Workouts, Progress, Referrals and Editor. The public homepage now includes a live-preview click-to-edit editor for its hero headline, intro and hero image. English/Punjabi switching is available in the header and translates the homepage and primary navigation; inner-page/member/admin translations remain planned. `src/automation.js` generates dashboard birthday and membership-expiry reminders. No attendance or QR attendance feature is part of this project. WhatsApp delivery, trainer-specific accounts and offline payment recording remain planned.

## Where things are
`src/app.js` wiring, security headers, favicon/theme routes, first-run gate | `src/routes/` public, setup, checkout, admin, webhook | `src/payments.js` Razorpay logic | `src/db.js` SQLite adapter | `src/settings.js` + `crypto.js` + `secret.js` stored config and encrypted secrets | `src/storage.js` uploads | `src/sample.js` optional starter content | `views/` EJS | `schema.sql` | `tests/`

## Data and configuration
- All state is in `data/` (`gym.db`, `uploads/`, `app.secret`). Back up that folder. `app.secret` encrypts the saved Razorpay secret/PAN; losing it means re-entering them.
- **Admin login (hosting): `ADMIN_EMAIL` + `ADMIN_PASSWORD`** (8+ chars; optional `ADMIN_NAME`). On every start `src/bootstrap.js` creates that owner or, if the email exists, resets its password/role to match. With `NODE_ENV=production` the site **refuses to start** if they are missing, so `/setup` is never exposed publicly. Locally (no variables) the browser `/setup` screen still works.
- Optional environment variables: `PORT`, `HOST` (defaults to 127.0.0.1 locally, 0.0.0.0 when `PORT` is set), `DATA_DIR`, `UPLOAD_DIR`, `APP_SECRET` (overrides the generated one), `NODE_ENV=production`, `OPEN_BROWSER=1` (the launchers set it).
- Everything else (branding, Razorpay keys, PAN/GSTIN, contact, social links) is edited in Admin > Settings.

## Decisions and how to change them
| Decision | Default | To change |
|---|---|---|
| Database | SQLite file via `node:sqlite` | `src/db.js` keeps a Postgres-style `query($1,...)` API; swap the adapter and `schema.sql` for PostgreSQL |
| Payments | Razorpay (cards, UPI, net banking) | Replace `src/payments.js` and `src/routes/webhook.js` |
| Subscriptions | Prepaid periods (month, 3 months, year); renewals extend from current expiry | Use Razorpay Subscriptions + `subscription.*` events in `applyEvent` |
| Images | Local disk, png/jpg/webp/gif, 5 MB (SVG blocked) | `src/storage.js` |
| Page text | Generic content blocks in named slots (`SLOTS` in `src/routes/admin.js`) | Add a slot, then render it in a view |
| Sessions | SQLite table (`src/sessionStore.js`), cookie `secure:'auto'` | n/a |

## Hosting online
Any Node 22.13+ host with a **persistent disk** for `data/` (Render, Railway, Fly, VPS). Set `PORT` as the host dictates, serve over HTTPS, and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the service's Environment (a `render.yaml` Blueprint is included) and log in at `/login`. Then add the Razorpay webhook (`https://YOUR-DOMAIN/webhooks/razorpay`; events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`) and paste its secret in Settings > Advanced.

## Payment flow
Checkout creates a local order priced from the DB, then a Razorpay order. The browser callback (`/checkout/verify`) and the webhook both call an idempotent `markPaid`. Signatures use HMAC-SHA256 with constant-time comparison; the webhook verifies the raw body. Refunds start in Admin > Orders and finish when `refund.processed` arrives (a full refund cancels the linked subscription).

## Security
bcrypt passwords; role checks on every admin route (owner-only settings, refunds, deletions of orders/subscribers/staff); rate-limited login/register/contact/setup; strict CSP (Razorpay + Google Fonts allowed, no inline scripts, confirms via `data-confirm`); cross-site POSTs rejected (`Sec-Fetch-Site` + `Origin`); open-redirect-safe `next`.

## What was verified
Run offline in the build environment: payment/webhook/subscription logic and the SQLite adapter against a real database (`tests/payments.test.js`), session store, sample-content seeding, product image arrays, all EJS templates rendered with sample data, and the full app wiring loaded with stubbed web packages. **Not run there:** the live HTTP server and a real Razorpay checkout (no package install or network). `tests/site.test.js` covers the HTTP flow and runs after `npm install`; do one Razorpay test-mode payment before going live.
