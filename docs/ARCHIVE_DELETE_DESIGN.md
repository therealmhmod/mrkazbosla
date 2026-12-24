# Archive, Trash, Delete & Void Design — Bousla Center (مركز بوصلة)

## 1. Three-Level Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> Active
    Active --> Archived: أرشفة (archived_at set)
    Archived --> Active: استعادة (archived_at = NULL)
    Active --> Trashed: حذف (deleted_at set)
    Archived --> Trashed: حذف (deleted_at set)
    Trashed --> Active: استعادة (deleted_at & archived_at = NULL)
    Trashed --> Purged: حذف نهائي (no history -> hard DELETE)
    Trashed --> Anonymized: حذف نهائي (Client WITH history -> PII wiped, ledger intact)
```

- **Active (`archived_at IS NULL AND deleted_at IS NULL AND anonymized_at IS NULL`):** Default view everywhere (lists, pickers, global search, calendar pickers, new bookings, active counts, weekly follow-ups).
- **Archived (`archived_at IS NOT NULL AND deleted_at IS NULL`):** Hidden from default lists/pickers/new bookings/weekly follow-ups; visible in `المؤرشفين` (`?view=archived`) and restorable at any time. Profile remains accessible with a clear `"هذا العميل مؤرشف"` banner + restore button; historical sessions/statements/reports still resolve and tag `"مؤرشف"`.
- **Trash (`deleted_at IS NOT NULL AND anonymized_at IS NULL`):** Hidden everywhere including archive view; visible in `المحذوفات` (`?view=trash`) and restorable with `"استعادة"`. Historical screens tag `"محذوف"`.
- **Permanent Delete (from Trash only, requires typed confirmation):**
  - **No history:** Hard-deleted together with non-financial children.
  - **Client WITH history:** Anonymized in place (`full_name = "عميل محذوف #<short8>"`, all PII, phones, guardian info, notes, assessment text & file bytes wiped, audit summaries scrubbed; `sessions`, `payments`, `ledger_entries` remain 100% untouched so finance reconciles).
  - **Specialist / Service WITH history:** Cannot be hard-deleted (names are part of financial records); rejected server-side with an Arabic explanation.

---

## 2. Per-Entity Matrix

| Entity | Archive | Trash (Delete) | Restore | Permanent Delete / Void |
|---|---|---|---|---|
| **Client** | Yes (warns on future appts / non-zero balance; optional cancel future) | Yes (same warning + optional cancel future) | Yes (unless anonymized; checks active name+phone conflict) | No history → hard DELETE · With history → **Anonymize PII** (`anonymized_at` set) |
| **Specialist** | Yes (warns on future appts / unpaid balance; optional cancel future) | Yes (same warning) | Yes | No history → hard DELETE · With history → **Blocked** (stays in archive/trash) |
| **Service** | Yes (blocks new bookings; old snapshots unchanged) | Yes | Yes | No history → hard DELETE · With history → **Blocked** |
| **Appointment** | N/A (use existing Cancel) | Hard DELETE allowed **only** for non-attended appointments (`scheduled`, `cancelled`, `no_show` with no session history). Supports recurring scope: `single` / `following` / `all`. | N/A | Attended appointments must first use `undo_attendance`. |
| **Payment** | Never deleted | Never deleted | N/A | **Void (`void_payment`)** with required reason → sets `voided_at/by/reason` + appends reversal entry in `ledger_entries`. Cannot void twice. |
| **Specialist Payout** | Never deleted | Never deleted | N/A | **Void (`void_payout`)** with required reason → sets `voided_at/by/reason`; excluded from paid totals while remaining visible in history. Cannot void twice. |
| **Follow-up / Assessment report / Assessment file / Relation / Specialist-service / Hours** | N/A | Hard DELETE allowed (non-financial) with audit; deleting an assessment file removes stored `bytea` bytes. | N/A | Hard DELETE |
| **Audit Log** | Immutable | Never deletable | N/A | Never deletable |

---

## 3. Schema Changes (Migrations `0012` & `0013`)

- **`0012_lifecycle_columns_and_indexes.sql`**:
  - `clients`: `archived_by`, `archive_reason`, `deleted_at`, `deleted_by`, `delete_reason`, `anonymized_at`
  - `specialists`: `archived_by`, `archive_reason`, `deleted_at`, `deleted_by`, `delete_reason`
  - `services`: `archived_by`, `archive_reason`, `deleted_at`, `deleted_by`, `delete_reason`
  - `payments`: `voided_at`, `voided_by`, `void_reason`
  - `specialist_payouts`: `voided_at`, `voided_by`, `void_reason`
  - Partial indexes for active (`archived_at IS NULL AND deleted_at IS NULL`) and trash queries.
- **`0013_lifecycle_functions.sql`**:
  - Atomic PL/pgSQL functions: `archive_client`, `trash_client`, `restore_client`, `purge_or_anonymize_client`, `archive_specialist`, `trash_specialist`, `restore_specialist`, `purge_specialist`, `archive_service`, `trash_service`, `restore_service`, `purge_service`, `void_payment`, `void_payout`, `delete_appointment`.

---

## 4. PII Inventory (Scrubbed on Client Anonymization)

| Table | Columns Wiped on Anonymization |
|---|---|
| `clients` | `full_name` → `"عميل محذوف #<id8>"`, `phone` → `"00000000000"`, `second_phone`, `whatsapp_phone`, `date_of_birth`, `guardian_name`, `guardian_relation`, `guardian_phone`, `guardian_second_phone`, `case_summary`, `referral_source`, `discount_reason` (`full_name_normalized` auto-updates as generated column) |
| `assessment_files` | Rows deleted (`data` bytea removed) |
| `assessment_reports` | `test_name` → `"محذوف"`, `result_summary`, `report_text`, `file_key`, `file_name`, `file_content_type`, `file_size` |
| `followups` | `note` → `""` |
| `appointments` | `notes` → `""`, `cancel_reason` → `NULL` |
| `client_relations` | All links deleted |
| `audit_log` | `summary` for `entity='client' AND entity_id=<id>` replaced with `{"anonymized": true}` (action rows preserved) |

---

## 5. Cross-Cutting Visibility Rules

- **Lists & Pickers (default `view=active`):** Exclude `archived_at IS NOT NULL`, `deleted_at IS NOT NULL`, and `anonymized_at IS NOT NULL`.
- **Global Search:** Excludes archived/trashed/anonymized by default; offers `"تضمين المؤرشفين"` toggle (`includeArchived=1`).
- **Weekly Follow-ups & Dashboard Low-Balance/Debt Watchlists:** Hide archived/trashed/anonymized clients from active follow-up queues; keep debt totals accurate in Finance.
- **Finance / Statements / Timeline / Old Appointments:** Always resolve historical names (tagging `مؤرشف` / `محذوف`); `getDailyCash` & `getSpecialistStatement` exclude `voided_at IS NOT NULL` from net totals while displaying voided rows clearly marked as `ملغاة`.
- **Archived Client Profile:** Opens normally with a prominent `"هذا العميل مؤرشف"` banner + `"استعادة"` button; new bookings are disabled, while settling an existing debt payment remains allowed if balance < 0.
