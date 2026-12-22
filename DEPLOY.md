# DEPLOY.md — production deployment checklist (owner-executed)

You deploy; the code is deploy-ready. Follow these steps **in order**.
Placeholders like `<prod-domain>` must be replaced. Nothing here needs the
AI Gateway or Realtime (both are provisioned on the Neon project but unused
by the app — no credits or origin config required).

## 0. Prerequisites

- Cloudflare account + `npx wrangler login`
- Neon CLI signed in (`neon login`), repo checked out on branch `build/bousla-v1`
- `npm install` completed, Node ≥ 20

## 1. Create Cloudflare resources

```bash
# Private R2 bucket for assessment files (name must match wrangler.jsonc)
npx wrangler r2 bucket create bousla-files

# Hyperdrive config pointing at the Neon PRODUCTION branch pooled connection string.
# Get it without printing secrets into chat:
neon env pull --branch production --file .env.prod.local
npx wrangler hyperdrive create bousla-hyperdrive --connection-string "<DATABASE_URL from .env.prod.local>"
# → note the printed id
```

Edit `wrangler.jsonc`: replace the placeholder Hyperdrive `id`
(`00000000…`) with the real id from the previous step. Keep the
`localConnectionString` placeholder (local preview only; the committed
`scripts/make-local-wrangler.mjs` overrides it locally). Keep
`bucket_name: "bousla-files"`. Commit this change.

## 2. Set production secrets (never in wrangler.jsonc)

```bash
npx wrangler secret put NEON_AUTH_BASE_URL          # production branch value from .env.prod.local
npx wrangler secret put NEON_AUTH_COOKIE_SECRET     # fresh value: openssl rand -base64 32
npx wrangler secret put DATABASE_URL                # fallback only (Hyperdrive is primary)
```

## 3a. Optional hardening — least-privilege app role

By default the app connects as the branch owner role. For defense in depth,
create a dedicated role **without DDL** and point Hyperdrive/`DATABASE_URL`
at it (migrations keep using the owner connection string):

```sql
CREATE ROLE bousla_app LOGIN PASSWORD '<strong-random>';
GRANT CONNECT ON DATABASE neondb TO bousla_app;
GRANT USAGE ON SCHEMA public TO bousla_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bousla_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO bousla_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO bousla_app;
-- Views are covered by the SELECT grant above. No CREATE/DROP privileges.
```

Then create the Hyperdrive origin with this role's connection string and set
`DATABASE_URL` to it as well. Verify login + one attendance still work.

## 3. Apply migrations to the production branch (before deploying code)

```bash
# PowerShell:
$env:BOUSLA_ENV_FILE=".env.prod.local"; $env:ALLOW_PRODUCTION_MIGRATE="1"; npm run db:migrate
# Bash:
BOUSLA_ENV_FILE=.env.prod.local ALLOW_PRODUCTION_MIGRATE=1 npm run db:migrate
```

Verify the auth config on production (sign-up must stay disabled):

```bash
neon neon-auth config email-password get --branch production
# Disable Sign Up: true
```

Do **not** run `npm run db:seed` on production (it inserts demo clients).

## 4. Create staff accounts (production branch)

Public sign-up is disabled everywhere. Use the guarded `staff:create` script
(it temporarily enables sign-up, generates a 24-character cryptographically
random password, creates the user, verifies sign-in, and immediately re-disables
sign-up):

```bash
# First ensure .env.prod.local exists (from step 1):
npm run staff:create -- --branch production --i-know-this-is-production --name "Reception 1" --email "reception1@example.com"
npm run staff:create -- --branch production --i-know-this-is-production --name "Reception 2" --email "reception2@example.com"
```

Replace the placeholder emails (`reception1@example.com`, `reception2@example.com`)
with your real staff emails before running on production. To reset a staff password
later:

```bash
npm run staff:reset-password -- --branch production --i-know-this-is-production --email "<staff-email>"
```

Confirm public sign-up remains disabled:

```bash
neon neon-auth config email-password get --branch production
# Disable Sign Up: true
```

Hand credentials to staff over a secure channel; change them after first login
if delivered insecurely.

## 5. Trusted domain for Neon Auth

```bash
neon neon-auth domain add https://<prod-domain> --branch production
neon neon-auth domain list --branch production
```

(Include scheme, no trailing slash. Localhost is pre-approved for dev.)

## 6. Connect the repo to Cloudflare Workers Builds

In the Cloudflare dashboard (**Workers & Pages → Create → Import repository**),
connect this GitHub repo and set:

- **Build command:** `npm run cf:build`
- **Deploy command:** `npx opennextjs-cloudflare deploy`
- **Root directory:** `/` (repo root)

Merge `build/bousla-v1` to `main` through a PR; Workers Builds deploys on push
to `main` and builds previews for PR branches. (Local `npm run deploy` does
build+deploy in one step if you ever deploy manually.)

## 7. Custom domain (optional but recommended)

Worker → Settings → Domains & Routes → add `<prod-domain>`. Then repeat step 5
with the real domain if you used a placeholder, and set `APP_ENV=production`
(already the `wrangler.jsonc` var).

## 8. Post-deploy smoke checklist

1. `curl -i https://<prod-domain>/login` → 200, Arabic RTL login page.
2. Sign in with a staff account → lands on the dashboard (الرئيسية) with sidebar.
3. Clients → create a throwaway client → delete/archive it (test data only).
4. Calendar → book a test appointment → panel → حضر → check the client profile
   balance changed and a follow-up appeared under المتابعة الأسبوعية. Then
   التراجع عن الحضور to undo cleanly.
5. Finance → اليوم shows today's cash; Specialist statement loads.
6. Sign-up rejection:
   `curl -s -X POST https://<prod-domain>/api/auth/sign-up/email -H 'Content-Type: application/json' -d '{"name":"x","email":"x@example.com","password":"Password123!"}'`
   → `400 …EMAIL_PASSWORD_SIGN_UP_DISABLED`.
7. Signed-out: open `https://<prod-domain>/clients` in a private window →
   redirected to `/login`.

## 9. Rollback

- **App:** Cloudflare dashboard → Worker → Deployments → previous deployment →
  **Rollback**. (Migrations are kept backward-compatible for one deploy, so a
  code rollback alone is safe.)
- **Data:** Neon point-in-time restore creates a *new* branch
  (`neon branches restore <name> "production@<timestamp>"`) — inspect it before
  switching connection strings; restoring discards writes after the chosen
  point. Prefer app rollback + ledger reversal entries for mistakes.

## 10. Ongoing

- Backups: Neon PITR (see README) + occasional `pg_dump` of the production
  branch direct connection string.
- Staff accounts: create/disable only via the Neon CLI steps above.
- Realtime/AI Gateway: intentionally unused in v1 (see `docs/ASSUMPTIONS.md`);
  no credits, origins, or secrets needed for them.
- **Performance & Neon cold-start decision:** See `docs/PERFORMANCE.md` for full
  benchmarks (0.1–3.3 ms warm SQL, 0 CLS, 0 TBT, ~1.68 MiB gzipped Worker).
  After idle scale-to-zero, the first Neon query warms shared buffers (~11–88 ms
  compute + wake-up time). During clinic reception hours, consider raising
  Neon's auto-suspend timeout (e.g. 30–60 min) or disabling scale-to-zero on
  `production` in the Neon console.
