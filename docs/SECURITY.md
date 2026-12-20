# Security audit

Basis: OWASP Next.js Security Cheat Sheet, ASVS, WSTG. Automated checks live in
`tests/security/` (Vitest) and `e2e/security/` (Playwright), run via
`npm run test:security`. This file is updated every stage; Stage 11 is the full audit.

## Stage 0
| # | Check | Result |
|---|-------|--------|
| A1 | Route inventory: (app) layout calls `requireStaffOrRedirect`; every non-auth API route must reference an auth guard | PASS (`tests/security/route-inventory.test.ts`) |
| A2 | Sign-up endpoint rejected | PASS — `400 EMAIL_PASSWORD_SIGN_UP_DISABLED` (Playwright + manual probe on all branches) |
| A3 | Session cookie flags | PASS (observed) — `__Secure-neon-auth.session_token`; HttpOnly + Secure set by Managed Auth cookie handling. SameSite verified in Stage 11 pass |
| A4 | Login errors do not enumerate accounts | PASS — generic Arabic message for any sign-in failure |
| B5 | `x-middleware-subrequest` forgery (CVE-2025-29927) | PASS — still redirected to /login; real validation in `requireStaff()`; Next.js 16.5.3 installed (patched) |
| E12 | Headers: CSP `frame-ancestors 'none'`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS; `X-Powered-By` removed | PASS (Playwright header test) |
| G14 | No `dangerouslySetInnerHTML` in app/components | PASS (inventory test) |
| — | Sign-up disabled verified on production, dev, test branches | PASS |

Open items carried forward: rate-limiting behaviour of Managed Auth on repeated
failed logins (A4, test in Stage 11), cookie SameSite attribute assertion (A3),
full OWASP list in Stage 11.
