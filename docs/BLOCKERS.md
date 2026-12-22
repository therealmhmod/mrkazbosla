# Blockers — things only the owner can do

## Needed before first production deploy (see DEPLOY.md for the full list)
- Create the Cloudflare R2 bucket and Hyperdrive config; put their real ids in
  `wrangler.jsonc` (currently placeholders).
- Set production secrets with `wrangler secret put`:
  `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `DATABASE_URL` (fallback only;
  production traffic should use the `HYPERDRIVE` binding).
- Create real staff accounts on the production branch:
  `neon neon-auth user create` (one per staff member), then hand over credentials securely.
- Add the production domain as a Neon Auth trusted domain:
  `neon neon-auth domain add https://<prod-domain>`.
- Connect the GitHub repo to Cloudflare Workers Builds (build/deploy commands in DEPLOY.md).
- Decide the retention/backup policy (PRD open question 6) and confirm assumptions A1–A8
  in `docs/ASSUMPTIONS.md`.

## Known external state
- Neon AI Gateway is provisioned on the project but unused by the app and has no
  credits (all models `enabled:false`). No action needed unless the owner wants AI features.
- The OpenCode MCP config for the Neon MCP server failed during `neon init`
  (`C:\Users\<user>\.config\opencode\opencode.json` contains invalid JSON).
  Fix that file, then run `neon mcp -y --agent opencode`. Does not affect the app.

## Stage-gate blockers
- None currently. Anything added here must include what was tried and the exact error.
- Note (2026-12-22): `neon env pull` failed once for the Realtime secret with
  “supplied credentials do not pass authentication” (expired OAuth token for
  that call), while other Neon API calls kept working. If it recurs, run
  `neon login` to refresh. The app does not use Realtime, so it is not blocked.
