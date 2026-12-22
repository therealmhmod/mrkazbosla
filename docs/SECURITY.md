# Security audit

Basis: OWASP Next.js Security Cheat Sheet, OWASP ASVS (authentication, session,
access control, input validation, file upload, error handling, logging) and
OWASP WSTG. Automated checks live in `tests/security/` (Vitest) and
`e2e/security/` (Playwright); run them with `npm run test:security`.
Stage 11 (2026-12-22) is the full audit on a freshly reset Neon `test` branch.

## A. Authentication and session
| # | Check | Result |
|---|-------|--------|
| A1 | Route inventory: (app) layout enforces `requireStaffOrRedirect`; every non-auth API route references an auth guard; **every** `src/server/actions/*` module goes through `withStaffAction` (requireStaff + Zod) | PASS — `tests/security/route-inventory.test.ts` |
| A2 | Sign-up rejected | PASS — `400 EMAIL_PASSWORD_SIGN_UP_DISABLED` via app proxy and direct Managed Auth API; disabled on production/dev/test branches |
| A3 | Session cookie flags + logout | PASS — observed `__Secure-neon-auth.session_token` with HttpOnly + Secure + SameSite (Lax/Strict) in `stage11-security.spec.ts`; browser logout clears the cookie jar and protected pages redirect again. **Residual:** a *replayed* pre-logout cookie may be honored from the signed session-data cache for up to ~60s (`sessionDataTtl: 60`) — bounded, accepted tradeoff vs. HttpOnly+Secure theft resistance |
| A4 | Login failure messages do not enumerate accounts | PASS — identical generic Arabic error for any sign-in failure (`stage00` wrong-password test). Rate-limit probe (8 rapid failures): all rejected with the same code; any 429s observed are recorded — see run output. If upstream rate-limiting is absent it is a documented gap: compensating controls are short session-cache TTL + generic errors; revisit if staff count grows |

## B. Middleware bypass (CVE-2025-29927)
| # | Check | Result |
|---|-------|--------|
| B5 | `x-middleware-subrequest` forgery | PASS — protected routes still redirect to /login (Playwright). Access never depends on middleware: real validation is `requireStaff()` in layout/actions/routes. Installed **Next.js 16.5.3** (patched for CVE-2025-29927) and **@opennextjs/cloudflare 1.21.2**; middleware is edge cookie-presence only |

## C. Access control and data exposure
| # | Check | Result |
|---|-------|--------|
| C6 | `/api/files/<key>` unauthenticated / traversal / encoded traversal / null bytes | PASS — 401 unauthenticated; 400 for traversal/invalid keys; 404 for unknown keys; keys must exist as assessment-report rows (`stage05` + `stage09`) |
| C7 | Cross-origin server-action forgery | PASS — forged `Origin` + fake `Next-Action` is rejected (4xx/500 for unknown action id; the action never executes). Next.js same-origin action checks remain at defaults; no extra `allowedOrigins` are configured |
| C8 | Unknown/malformed/archived ids | PASS — custom Arabic 404 with real HTTP 404, never 500 or another record (clients/specialists/files), archived entities 404 on profile/edit (`stage01`, `stage09`) |

## D. Injection and output encoding
| # | Check | Result |
|---|-------|--------|
| D9 | SQL injection in search/text fields | PASS — payloads (`' OR '1'='1`, `'; DROP TABLE…`, UNION) render the list normally and the table survives (`stage11`). All queries are parameterized Drizzle/`sql` templates or SQL functions with bound params; the only dynamic SQL text is a cast array literal built from DB-generated UUIDs |
| D10 | Stored XSS (names, notes, summaries, assessment text, WhatsApp template) | PASS — React text rendering everywhere (no `dangerouslySetInnerHTML`, enforced by inventory test); Playwright stores an `<img onerror>` client name and asserts it renders as inert text with no script execution (`stage11`). CSV cells are formula-escaped |
| D11 | CSV injection | PASS — `= + - @` leading cells prefixed with `'` (`tests/unit/csv.test.ts`), verified in the statement export flow |

## E. Headers and transport
| # | Check | Result |
|---|-------|--------|
| E12 | CSP (frame-ancestors 'none', no `unsafe-eval` in production), nosniff, Referrer-Policy, Permissions-Policy (camera/mic/geolocation denied), HSTS, X-Frame-Options DENY, Cache-Control `private, no-store` on authenticated pages/APIs, no X-Powered-By | PASS (`stage00` + `stage11` header tests). `script-src 'unsafe-inline'` remains in production because Next.js emits inline bootstrap scripts without nonces in this setup; `unsafe-eval` is dev-only |

## F. File upload
| # | Check | Result |
|---|-------|--------|
| F13 | Wrong type, spoofed content-type (`evil.pdf.exe` bytes), double extension, oversized (>10 MB → 413), zero-byte (→ 400), HTML polyglot (→ 415) | PASS (`stage05`, `stage11`). Typing is by magic bytes only; storage keys are server-generated `assessments/<uuid>.<ext-from-bytes>`; files serve with `nosniff` + safe `Content-Disposition` |

## G. Secrets and logging
| # | Check | Result |
|---|-------|--------|
| G14 | No secrets in repo, git history, or built client bundles | PASS — `npm run secret-scan` (23 local secret values × tracked files + history + `.next/static` + `.open-next/assets`, pattern + exact-value checks, 0 findings). Only `NEXT_PUBLIC_*` could reach the browser and none is defined/secret |
| G15 | No client names/phones/notes/tokens in logs or error responses | PASS — automated grep test over `src/**` console calls for sensitive identifiers (`tests/security/route-inventory.test.ts`); audit summaries carry IDs/amounts/statuses only |
| G16 | Error responses contain no stack traces/SQL | PASS — error boundaries show a friendly Arabic page + digest reference only; API errors are `{error}` JSON (`stage09` asserts no `Error:`/stack/SQL text) |

## H. Database
| # | Check | Result |
|---|-------|--------|
| H17 | Ledger append-only even via raw SQL; least-privilege app role | PASS for append-only (trigger blocks UPDATE/DELETE/TRUNCATE; DB test). **PARTIAL for role:** the app currently connects as the Neon branch owner role. Mitigation documented in `DEPLOY.md` §3a (dedicated `bousla_app` role without DDL for Hyperdrive/`DATABASE_URL`) — owner decision at deploy time |
| H18 | Money integrity under concurrency | PASS — parallel `mark_attended` charges exactly once (DB test); two-staff browser race rejected for the loser with a single charge (Stage 8 journey); parallel payments are transactional inserts |

## I. Dependencies
| # | Check | Result |
|---|-------|--------|
| I19 | `npm audit --omit=dev` | 0 critical, 0 high, **5 moderate** — all in dev-tooling transitives (`esbuild ≤0.24.2` via drizzle-kit dev-server advisory; `terser` sourcemap advisory). None ship in the Worker runtime. Fixes require breaking downgrades (drizzle-kit) — accepted risk, revisit on dependency updates |

## J. Realtime
| # | Check | Result |
|---|-------|--------|
| J20 | Unauthenticated subscribe / PII payloads / origins | N/A — Realtime is **not used** by the app (skipped in Stage 7, rationale in `docs/ASSUMPTIONS.md`). The Neon project service remains provisioned with localhost-only origins; no app code subscribes |

## Residual risks & accepted tradeoffs
- Session-data cache replay window ≤ ~60s after logout (A3, bounded and documented).
- Upstream login rate-limiting depends on Managed Auth behavior (A4 probe in Stage 11 run).
- App DB role is the branch owner until the owner applies DEPLOY §3a.
- Moderate dev-tooling advisories (I19) — no production exposure.
