# DEPLOY.md — First Production Launch (Cloudflare Workers Free + Neon Free)

Everything data-related lives in Neon (Postgres + Managed Neon Auth + private `assessment_files` table). No Cloudflare Hyperdrive, R2, KV, or custom domain is required. `wrangler.jsonc` is complete and ready to deploy as-is.

## Cloudflare Workers Builds Settings

Enter these exact values when connecting the GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Import repository**:

| Setting | Value |
|---|---|
| **Build command** | `npm run cf:build` |
| **Deploy command** | `npx opennextjs-cloudflare deploy` |
| **Root directory** | `/` (repo root) |
| **Node.js version** | `22` (auto-detected from `.nvmrc`) |

---

## Launch Steps (in order)

### 1. Commit and push to GitHub

```bash
git status
git add .
git commit -m "chore: prepare production launch on Workers Free + Neon"
git push origin <your-branch>
```

### 2. Connect the repository in Cloudflare Workers Builds

In **Cloudflare Dashboard → Workers & Pages → Create → Import repository**, select your repo and enter the build/deploy settings from the table above. Wait for the first deploy to finish and note your live URL: `https://bousla-center.<your-subdomain>.workers.dev`.

### 3. Paste runtime secrets (once)

Open your local gitignored file `.local/CLOUDFLARE_SECRETS.txt` and paste each `NAME=value` pair into:

**Cloudflare Dashboard → Workers & Pages → `bousla-center` → Settings → Variables and Secrets → Add (type: Secret)**

Required secrets:
- `DATABASE_URL` — Neon production pooled connection string (`-pooler`)
- `NEON_AUTH_BASE_URL` — Neon production Managed Auth base URL
- `NEON_AUTH_COOKIE_SECRET` — 32-byte random secret for signed session cookies

*(The build itself requires zero secrets; only runtime requests read these.)*

### 4. Register your `*.workers.dev` URL as a Neon Auth trusted domain

Run this single command locally (replace `<your-subdomain>` with the exact subdomain shown by Cloudflare after step 2):

```bash
neon neon-auth domain add https://bousla-center.<your-subdomain>.workers.dev --branch production
neon neon-auth domain list --branch production
```

### 5. Open the app and log in

1. Visit `https://bousla-center.<your-subdomain>.workers.dev/login`.
2. Sign in with `admin@markezbosla.app` and the password you provided.
3. Verify the dashboard loads, then change/rotate the admin password once logged in (see `npm run staff:reset-password` in `README.md`).

---

## Ongoing Notes

### Applying Database Migrations (`0012` & `0013` — Archive / Trash / Void System) to Production

Before pushing code that depends on migrations `0012_lifecycle_columns_and_indexes.sql` and `0013_lifecycle_functions.sql` to `main`, apply them to the Neon `production` branch from your local machine (with `DATABASE_URL` / `DATABASE_URL_UNPOOLED` pointing to production):

```bash
# PowerShell
$env:ALLOW_PRODUCTION_MIGRATE = "1"
npm run db:migrate
Remove-Item Env:ALLOW_PRODUCTION_MIGRATE
```

- **Backward compatibility:** Migration `0012` only adds nullable columns (`IF NOT EXISTS`) and new indexes; migration `0013` only adds new PL/pgSQL functions (`CREATE OR REPLACE FUNCTION`). Existing deployed code continues to run safely while the migration applies.
- **Rollback note:** Never edit applied migrations. If you need to roll back the application code, redeploy the previous commit in Cloudflare Workers; the added nullable columns and functions are harmless to older code.

- **Database & Backups:** Neon production is clean (all migrations applied, 0 business rows, 3 minimal default settings, 1 admin user, public sign-up disabled). Neon Free provides point-in-time branch restore; you can also run `pg_dump` against the production direct URL for manual backups.
- **Neon cold start:** After idle scale-to-zero on Neon Free, the first request warms the compute + shared buffers (~1–2s wake-up). Subsequent warm queries run in 0.1–3.3 ms.
- **Future development:** Production has no dev/test branches attached. Before running tests or migrations locally later, create a fresh Neon branch first (`neon branches create --name dev` / `neon branches create --name test`) — all test/seed/perf scripts refuse to run against the production branch.
- **Workers Free limits & CPU monitoring:** Worker Total Upload is ~8.12 MiB uncompressed (~1.69 MiB gzipped), well within the **64 MiB uncompressed** limit on Workers Free. The real Free-plan constraint for SSR pages is **10 ms CPU time per request** (database/network I/O wait does not count). After launch, watch for CPU errors in:
  - **Cloudflare Dashboard → `bousla-center` → Metrics → Errors → Invocation Statuses → "Exceeded CPU Time Limits"** (HTTP 1102)
  - **Cloudflare Dashboard → `bousla-center` → Logs (Workers Logs)** to inspect per-request CPU time.
  - If heavy SSR routes ever hit 1102 under real traffic, upgrading to **Workers Paid ($5/month)** raises the CPU limit to 30 seconds/request with zero code changes.
