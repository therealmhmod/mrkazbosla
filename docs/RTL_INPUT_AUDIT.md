# RTL & Input Layout Audit — Bousla Center (مركز بوصلة)

Comprehensive audit of every input-like control across Bousla Center (Stage R1 baseline and Stage R6 post-fix verification).

## Root Cause of the Settings & Adorned-Input Overlap Bug

In RTL (`<html dir="rtl">`), numeric/unit inputs were previously implemented as:
```tsx
<div className="relative">
  <Input dir="ltr" className="text-start pe-14" />
  <span className="absolute end-3 ...">أيام</span>
</div>
```
Because `dir="ltr"` was placed directly on `<Input>`:
1. `text-start` aligned the value (`"1"`) to the **physical left**.
2. `pe-14` (`padding-inline-end`) applied padding to the **physical right** (because the element's own direction was LTR).
3. Meanwhile, the `<span className="absolute end-3">` inherited `dir="rtl"` from `<html>`, placing `"أيام"` at the **physical left** (`left: 12px`) — **directly on top of `"1"`** with zero reserved padding!

## Shared Solution (`InputGroup` in `src/components/ui/input.tsx`)

Replace ad-hoc `relative` + `absolute` overlays with a single flex container (`InputGroup`):
- Outer container holds the border, background, radius, and `focus-within:ring-2 focus-within:border-primary`, inheriting `dir="rtl"`.
- `startAddon` (icons), the `<input className="min-w-0 flex-1 bg-transparent ...">`, and `endAddon` (unit text `"أيام"` / `"ج.م"`, `Ctrl K`, clear `×`, show/hide password) are **separate flex siblings** — making overlap structurally impossible.
- Numeric/money/phone/email inputs use `dir="ltr"` for value bidi correctness paired with `text-end` (which resolves to physical right = RTL inline-start), hide colliding native number spinners (`.bousla-no-spin`), and normalize pasted Arabic-Indic digits (`٠-٩` → `0-9`).
- `Select` wraps the native `<select>` with a real `ChevronDown` at `end-3` and reserved `pe-9`.

---

## Inventory of All Controls

| Route | Component | Control / Type | Adornments | Problem (Before) | Fix (R2) |
|---|---|---|---|---|---|
| `/settings` | `SettingsForm` | Follow-up delay (`number`) | Suffix `"أيام"` | **Critical overlap:** `"1"` renders directly on top of `"أيام"` + native spinner collision | Migrate to `InputGroup` (`endAddon="أيام"`, `noSpin`, `normalizeDigits`) |
| `/settings` | `SettingsForm` | Center phone (`tel`), WhatsApp template (`textarea`), week start (`select`) | None / Select chevron | `dir="ltr"` phone aligned to physical left; `Select` missing chevron | `text-end` on `dir="ltr"` phone; `Select` chevron |
| All `(app)` | `AppShell` | Global search (`text`/`search`) | Start `Search` icon, end `Ctrl K` / clear `×` | Ad-hoc absolute overlay | Migrate to `InputGroup` (flex siblings, zero overlap) |
| `/login` | `LoginForm` | Email (`email`), Password (`password`) | End show/hide eye button | Ad-hoc `absolute end-2` eye button; email aligned left | Migrate password to `InputGroup`; `text-end` on `dir="ltr"` email |
| `/clients` | `ClientsPage` | Search input (`search`), Status/Specialist (`select`) | Start `Search` icon | Ad-hoc `absolute start-3` icon; `Select` missing chevron | Migrate to `InputGroup`; `Select` chevron |
| `/clients/new`, `/clients/[id]/edit` | `ClientForm` | Default discount (`decimal`), phones (`tel`), DOB (`date`), text/textarea/select/switch | Suffix `"ج.م"` on discount | **Critical overlap:** discount number renders on top of `"ج.م"` | Migrate discount to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/clients/[id]` | `AddPaymentDialog` | Amount (`decimal`), method/kind/restricted (`select`), note (`text`) | Suffix `"ج.م"` on amount | **Critical overlap:** amount renders on top of `"ج.م"` | Migrate amount to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/`, `/calendar` | `AttendanceDialog` | Discount (`decimal`), pay-now (`decimal`), radio, file, textarea | Suffix `"ج.م"` on discount | **Critical overlap:** discount renders on top of `"ج.م"` | Migrate discount to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/finance` | `QuickPaymentDialog` | Search (`search`), amount (`decimal`), selects, note (`text`) | None / `Select` chevron | `dir="ltr"` amount aligned left; `Select` missing chevron | `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) + `Select` chevron |
| `/services` | `ServiceFormDialog` | Price (`decimal`), duration (`number`), name/category/switch | Suffix `"ج.م"` on price | **Critical overlap:** price renders on top of `"ج.م"` | Migrate price to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/specialists/[id]` | `SpecialistMatrix` | Specialist share (`decimal`) per service row | Suffix `"ج.م"` on each share | **Critical overlap:** share renders on top of `"ج.م"` | Migrate share to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/specialists/[id]` | `StatementActions` | Payout amount (`decimal`), method (`select`), date (`date`), note | Suffix `"ج.م"` on amount | **Critical overlap:** amount renders on top of `"ج.م"` | Migrate amount to `InputGroup` (`endAddon="ج.م"`, `normalizeDigits`) |
| `/specialists/[id]` | `SpecialistForm`, `SpecialistHours` | Phone, email, color, time (`time`), switch | None | `dir="ltr"` fields aligned left | `text-end` alignment |
| `/calendar` | `AppointmentDrawer` | Client search, specialist/service/duration selects, date, time, recurrence weeks | None / `Select` chevron | `Select` missing chevron | `Select` chevron + `noSpin` |
| `/clients/[id]?tab=timeline` | `TimelineWorkspace` | `from`/`to` date inputs | None | Date inputs in RTL | Verified clean |
| `/followups`, `/audit` | `FollowupCard`, `AuditPage` | Note (`text`), status (`select`), date/action filters | None / `Select` chevron | `Select` missing chevron | `Select` chevron |

---

## After-State Verification (Stage R6)

- **All 10 adorned inputs** migrated to `InputGroup` (flex siblings — zero `absolute` overlays on inputs); all `Select` elements now render an inline-end `ChevronDown` with `pe-9`.
- **Lint guard (`npm run lint:rtl`, wired into `npm run lint`):** `0` physical Tailwind classes in `src/`.
- **Digit normalization (`src/lib/digits.ts`, `tests/unit/digits.test.ts`):** Arabic-Indic (`٠-٩`), Persian (`۰-۹`), and `٫` normalize cleanly to Western `0-9` / `.` on numeric/money/phone fields.
- **Playwright bounding-box & visual QA (`e2e/demo/rtl-inputs.spec.ts` & `e2e/demo/search-box-rtl.spec.ts`):**
  - Settings delay (`"1"` + `"أيام"`, and `"١٤"` → `"14"`) verified with **0 overlap** at `1920`, `1280`, `1024`, and `390` px (`e2e/screenshots/rtl-settings-1280.png`, `e2e/screenshots/rtl-settings-390.png`).
  - Payment dialog (`"٢٥٠٠"` → `"2500"` + `"ج.م"`): `e2e/screenshots/rtl-payment-dialog.png`.
  - New client form (`"50"` + `"ج.م"` + mixed Arabic/Latin name): `e2e/screenshots/rtl-client-form.png`.
  - Specialist services matrix (share + `"ج.م"`): `e2e/screenshots/rtl-specialist-matrix.png`.
  - Login password (`InputGroup` eye toggle): `e2e/screenshots/rtl-login.png`.
  - Topbar global search (`Ctrl K` / clear `×` at 1920/1280/1024/390): `demo-output/search-qa/search-*.png`.
  - Axe WCAG 2A/2AA: **0 critical/serious violations**.
