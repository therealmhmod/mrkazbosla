# Blockers — things only the owner can do

## Remaining owner actions for first production launch (see DEPLOY.md)
- Commit and push the working tree to GitHub.
- Connect the GitHub repository in Cloudflare Workers Builds (`npm run cf:build` / `npx opennextjs-cloudflare deploy`, Node 22).
- Paste the 3 runtime secrets from local gitignored `.local/CLOUDFLARE_SECRETS.txt` (`DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`) into Cloudflare Dashboard → `bousla-center` → Settings → Variables and Secrets (type: Secret).
- Register the live `*.workers.dev` URL as a Neon Auth trusted domain once Cloudflare assigns the subdomain:
  `neon neon-auth domain add https://bousla-center.<your-subdomain>.workers.dev --branch production`
- Log in with `admin@markezbosla.app` and rotate the initial password.

## Resolved during launch preparation
- Hyperdrive & R2 removed: the Worker connects directly to Neon via `@neondatabase/serverless` WebSocket `Pool`, and assessment files are stored privately in Neon (`assessment_files` table, max 5 MB).
- Production Neon database is migrated, clean (0 business rows, 3 default settings), has 1 admin user (`admin@markezbosla.app`), public sign-up disabled, Realtime disabled, and no dev/test/perf branches attached.
- Snapshot `before-final-clean` (`snap-silent-resonance-bgb4x5z8`) is kept on Neon until the owner decides to delete it.

## Stage-gate blockers
- None.
