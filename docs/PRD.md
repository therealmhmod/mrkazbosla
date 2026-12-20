# PRD: Bousla Center Management System (نظام مركز بوصلة)

Version: 1.0 (draft for review)
Language of UI: Arabic (RTL). Language of docs/code: English.
Platform: Web only. Users: 1-2 staff members, same permissions.

---

## 1. Overview

Bousla Center provides psychiatry, behavior modification, family support, and marital therapy to children and adults. Staff are doctors and specialists. Services include regular sessions and assessments (e.g., IQ tests).

This system is the center's internal operating tool. It manages clients, appointments, attendance, prepaid balances and payments, per-session money splits between the center and the specialist, specialist statements, and weekly follow-up of clients who attended.

Out of scope for v1: center expenses (rent, salaries), online booking by clients, automatic WhatsApp sending, mobile app, multiple roles/permissions, multi-branch.

## 2. Users

One or two staff members (reception/admin) use the system, sometimes at the same time. Everyone has full access. No role separation in v1. Specialists do not log in.

Login is required (email + password). Session notes are not restricted internally.

## 3. Core Concepts

- **Client**: any person receiving service. One profile per individual. A couple or family = separate profiles per person (optionally linked, see 5.1).
- **Specialist**: a doctor or specialist who delivers services.
- **Service**: something the center sells (e.g., psychiatric session, behavior session, IQ test). Has a fixed price.
- **Appointment**: a booked slot for one client, one specialist, one service.
- **Session record**: an appointment that was attended. Creates a charge for the client and an earning for the specialist.
- **Client balance (wallet)**: money the client has paid in advance, minus charges for attended sessions.
- **Follow-up**: a weekly task to check on a client who attended.

## 4. Money Rules (critical, read carefully)

### 4.1 Price
- Each service has a fixed price (e.g., 220 EGP).
- A client may have a discount. Discount is a fixed amount off per session (not percent), set on the client profile as a default and overridable per session.
- Final session price = service price - discount.

### 4.2 Split between center and specialist (fixed amounts, NOT percentages)
- For every (specialist, service) pair, the center stores: `price` is the service price, `specialist_share` is a fixed amount in EGP.
- Center share = price - specialist_share (derived).
- Example: session 220, specialist A gets 100 (center 120); specialist B gets 80 (center 140). Same service, different specialist share.
- Assumption A1: when a discount applies, the **center absorbs the discount** and the specialist's fixed share stays unchanged. Center share = final price - specialist_share. (Needs confirmation; see Open Questions.)
- At the moment a session is marked attended, the system **snapshots** price, discount, specialist_share, center_share on the session record. Later price/share changes never alter past records.

### 4.3 Advance payment (not a package)
- A client can pay money in advance (e.g., 10 x 220 = 2200). This is just money added to the client's balance.
- No expiry. The balance is used until it finishes.
- Optional restriction: the deposit can be marked "any specialist" or "specialist X only".
- Each attended session deducts its final price from the client's balance. UI shows approximate sessions remaining (balance / typical session price).
- Absent (no-show) or cancelled sessions deduct nothing. (The advance is money, not a bundle of sessions.)
- Assumption A2: if balance is insufficient at attendance time, the remaining amount stays as "due" (debt) on the client, or the receptionist records a payment right then.

### 4.4 Payments
- Payment methods: Cash, Vodafone Cash, InstaPay.
- Payment types: advance deposit, payment for a session (pay at desk), refund (manual).
- Every payment records amount, method, date, optional note, optional restriction to a specialist.
- Client balance = sum(payments) - sum(session charges) - refunds. Positive = credit, negative = client owes.
- Implementation guidance: use a ledger (append-only entries). Do not store balance as an editable column.

### 4.5 Revenue and specialist earnings
- Revenue is recognized when a session is attended (not when advance is paid). Cash received is tracked separately.
- Specialist earning is created per attended session = snapshotted specialist_share.
- Center earning per attended session = snapshotted center_share.

### 4.6 Specialist statements and payouts
- Each specialist has a statement for any date range (weekly, monthly, custom; both supported with a date filter).
- Statement shows: each attended session (date, client, service, specialist_share), total earned, payouts already made, remaining balance owed.
- A payout record: specialist, amount, method, date, note. Payouts reduce the owed balance.
- Statement is printable (print stylesheet / PDF via browser print) and exportable to CSV.

## 5. Features

### 5.1 Client Management
- Create/edit/archive client. Fields: full name, phone (primary), second phone, WhatsApp number (default = phone), date of birth, gender, is_child flag (derived from age < 18, editable), guardian name and guardian phone (for children), case summary (free text, "نبذة عن الحالة"), referral source (optional), default discount amount, status (active / inactive / archived), created_at.
- Optional link between clients (e.g., spouse, parent, child) as "related clients" for quick navigation. Each still has their own file.
- Search by name or phone, filter by status, specialist.
- Client profile page tabs: Overview, Timeline (mind map), Appointments, Payments and balance, Assessments, Follow-ups.

### 5.2 Client Journey / Timeline (the "mind map")
A visual history from registration until today, per client. Show:
- Registration date (root node).
- Branch per specialist the client has seen, with first and last session dates and session count.
- Events along each branch: appointments attended, no-shows, cancellations, assessments taken (with report link), transfer from one specialist to another, deposits and payments, follow-ups.
- Two views: (a) graph/mind-map view (root -> specialists -> events), (b) chronological list view.
- Filters by event type and date range.
- Derived from existing data (no manual entry), except optional manual notes.
- Concurrent specialists are shown as parallel branches. "Left specialist" = specialist marked as ended for the client (explicit action "end care with this specialist") or inferred as inactive for 60+ days (display only).

### 5.3 Specialists and Services
- Specialist CRUD: name, type (psychiatrist, psychologist, behavior specialist, speech, etc.), phone, active flag, working hours.
- Service CRUD: name, category (psychiatry, behavior, family, marital, assessment, other), price, default duration, `is_assessment` flag, active flag.
- Specialist-Service matrix: which services a specialist offers and the specialist_share for each. Center share shown as derived.

### 5.4 Appointments and Calendar
- Calendar views: day, week, per specialist, all specialists.
- Create appointment: client, specialist, service, date, start time, duration (default from service), notes.
- Conflict detection: warn (and block by default) if the specialist already has an overlapping appointment. Warn if the client has an overlap.
- Statuses: scheduled, attended, no_show, cancelled, rescheduled (original kept with link to new).
- Recurring appointments (weekly for N weeks) supported.
- Quick actions: mark attended, mark no-show, cancel, reschedule.
- Working hours and days off per specialist limit available slots.

### 5.5 Attendance
- Marking attended triggers: snapshot of price/discount/shares, a charge on the client ledger, an earning for the specialist, and automatic creation of a follow-up task (see 5.7).
- Allow undo/correction of attendance mistakes by authorized action with audit log (the ledger entries are reversed, not deleted).
- Attendance report: by day, by specialist, by client (attended / no-show / cancelled counts and rates).

### 5.6 Assessments (e.g., IQ test)
- An assessment is a service with `is_assessment = true`, usually its own price and specific specialists.
- On attendance of an assessment appointment, staff can attach: test name, score/result summary, report text and optional file upload (PDF/image).
- Assessments appear on the timeline and in an Assessments tab.

### 5.7 Weekly Follow-up
- Whenever a client attends a session, a follow-up task is created (due the next day by default, configurable).
- Follow-up page "This Week": all clients who attended in the current week (week starts Saturday, Africa/Cairo) with:
  - client name, last session date, specialist, case summary snippet
  - follow-up status: pending, done, no_answer, postponed
  - buttons: Call (tel: link), WhatsApp (wa.me link with a prefilled editable Arabic template message)
  - note field, who followed up and when
- Filters: status, specialist, date range. Counter: "X of Y followed up".
- One follow-up task per client per week is enough (multiple sessions in the same week do not duplicate tasks).
- WhatsApp: open a link only. No automatic sending in v1.

### 5.8 Finance Views
- Daily cash summary: payments received by method.
- Revenue report: date range, by specialist, by service, center share vs specialist share.
- Clients with negative balance (owe money) and clients with remaining advance balance.
- Specialist statements and payouts (see 4.6).

### 5.9 Dashboard (home)
Today's appointments, pending follow-ups count, today's cash, clients owing money, clients with low remaining balance (less than 1 session), and quick actions (new client, new appointment, record payment).

### 5.10 Audit Log
Record who did what and when for: attendance changes, payments, price/share changes, deletions. Visible to all staff.

## 6. Non-Functional Requirements
- Arabic RTL UI, with Arabic-friendly fonts. Numbers displayed in Western digits (0-9) by default; make it a setting later.
- Dates in Africa/Cairo timezone. Store timestamps in UTC.
- Currency: EGP, stored as numeric(12,2). No floating point math.
- Works well on desktop and tablet; usable on phone.
- Fast: lists paginated, indexed searches.
- Data privacy: this is sensitive mental-health data. HTTPS only, authenticated access only (every server action and route checks the staff session; the browser never accesses the database directly), no public file storage (private R2 bucket, files served only through an authenticated route), regular backups (Neon point-in-time restore), no sensitive data in logs.
- Soft delete (archive) for clients, specialists, and services. Financial records are never hard-deleted.

## 7. Data Model (conceptual)

- Better Auth tables (`user`, `session`, `account`, `verification`) for staff accounts
- `clients`
- `client_relations` (client_id, related_client_id, relation_type)
- `specialists`
- `services`
- `specialist_services` (specialist_id, service_id, specialist_share) price lives on `services`
- `specialist_hours` (working schedule, days off)
- `appointments` (client, specialist, service, starts_at, ends_at, status, rescheduled_from_id, recurrence_group_id, notes)
- `sessions` (appointment_id unique, attended_at, snapshot_price, snapshot_discount, snapshot_final_price, snapshot_specialist_share, snapshot_center_share)
- `assessment_reports` (session_id, test_name, result_summary, report_text, file_path)
- `payments` (client_id, amount, method, kind: deposit|session_payment|refund, restricted_specialist_id nullable, paid_at, note)
- `ledger_entries` (client_id, entry_type: payment|session_charge|refund|reversal, amount signed, ref_id, created_at) append-only
- `specialist_payouts` (specialist_id, amount, method, paid_at, period_from, period_to, note)
- `followups` (client_id, source_session_id, week_start, status, channel, note, done_by, done_at)
- `client_specialist_links` (client_id, specialist_id, started_at, ended_at nullable) for explicit "ended care"
- `audit_log`
- `settings` (follow-up delay, message templates, week start day)

## 8. Key User Flows

1. **Register a client**: Clients -> New -> fill profile -> save -> optionally book first appointment and take a deposit.
2. **Book and attend**: Calendar -> New appointment -> (day of) mark attended -> system charges the client balance, records specialist earning, creates a follow-up task.
3. **Advance payment**: Client profile -> Payments -> Add deposit (amount, method, any specialist or specific) -> balance increases.
4. **Switch specialist**: Book with the new specialist; optionally mark the old specialist link as ended. Timeline shows the transfer.
5. **Weekly follow-up**: Follow-ups -> This Week -> call or open WhatsApp -> set status and note.
6. **Specialist statement**: Specialists -> pick specialist -> choose range -> review -> record payout -> print.

## 9. Assumptions (made by the author, please confirm)

- A1: Discount is absorbed by the center; specialist share is unchanged.
- A2: If balance is insufficient, the remainder becomes client debt.
- A3: Advance deposits never expire and are refundable only by a manual refund entry.
- A4: Week starts on Saturday.
- A5: Default follow-up due the day after the session.
- A6: Overlapping appointments for the same specialist are blocked by default.
- A7: All staff have full access; audit log provides accountability.
- A8: Authentication via email and password through Better Auth. Public signup is disabled; staff accounts are created by an admin script.

## 10. Open Questions

1. Who bears a discount: center only (A1), or shared with the specialist?
2. When a restricted deposit (specialist X only) is used up or specialist X leaves, what happens to the remainder (refund, convert to general)?
3. Do group sessions (couple therapy with two people in the same room) charge one fee or one per person? Current default: one appointment per client; for couples, create two appointments or one appointment with a split charge (decide).
4. Do assessment reports need to be printable on center letterhead?
5. Is there a need for sibling/family combined invoices?
6. Backup and data-retention policy for old client files.

## 11. Success Criteria
- Reception can book, mark attendance, and take payment in under 30 seconds each.
- Balance and specialist statements always reconcile (sum of ledger = displayed balances).
- Weekly follow-up list takes one click to reach and zero manual list building.
- No past financial record changes when prices or shares are edited.
