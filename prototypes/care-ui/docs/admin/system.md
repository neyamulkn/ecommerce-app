# সিস্টেম ও অডিট / System (modules, admins, audit, jobs, gateways, backups)
**Portal:** Admin · **Menu:** সিস্টেম · **Routes:** `/admin/system` (tabs modules, users, audit, jobs, gateways, backups) · **Who:** Super Admin (all), others read audit of their own actions · **Plan/add-on:** — · **MVP phase:** 1

## 1. What it does
"মডিউল, অ্যাডমিন, গেটওয়ে, অডিট লগ ও ব্যাকআপ": switch platform modules on/off (feature flags: POS, inventory, supplier network, stock network, online orders, doctor portal, patient portal, AI scan, AI care, offline POS beta, community), manage admin users and roles, read the platform audit log, watch background queues (pending, failed, rate) and retry, toggle gateways and security (SMS, email, payment, admin 2FA), and see/trigger backups.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab মডিউল ও অ্যাড-অন | name, type (core/pro/addon/phase 3/beta/later), on | toggle (`bizUpdate adm_modules`) |
| Tab অ্যাডমিন ও ভূমিকা | নাম, ইমেইল, ভূমিকা (Super Admin/Support/Medicine Curator/Finance), চালু | "নতুন অ্যাডমিন" FormDrawer, deactivate |
| Tab অডিট লগ | সময়, কে, কী করেছে, কার ওপর | filter / export |
| Tab কাজের সারি | সারি (sms-send, ai-rx-scan, offline-pos-sync, subscription-invoice, followup-reminders), অপেক্ষায়, আটকে গেছে, গতি, health | retry failed (`bizUpdate adm_jobs`) |
| Tab গেটওয়ে ও নিরাপত্তা | kind, name, detail (Sender ID CAREBD masking; bKash Tokenized Live; SSLCommerz; Nagad sandbox; Admin 2FA) | toggle |
| Tab ব্যাকআপ | time, size, type (Nightly full), status | "এখন ব্যাকআপ" (`bizAdd adm_backups`) |

## 3. User flows
1. Turn on "Offline POS (beta)" for pilot → feature flag on → POS shows offline capability for flagged tenants (open: per tenant rollout).
2. Add admin "Mitu Akter — Support" → invite email + OTP + 2FA enrol → active.
3. `subscription-invoice` failed 2 → open → see error → fix → retry → failed 0.
4. Nightly backup 03:00 → row ok 2.4 GB; manual backup before a migration.

## 4. Business rules
- Module off → its routes return 404/feature-disabled and menus hide them for everyone (platform-level), separate from plan/add-on gating.
- At least one active Super Admin; admin cannot deactivate self.
- 2FA mandatory for all admins (cannot be turned off in production).
- Payment gateway "Live" toggles need Super Admin + confirm; sandbox in staging only.
- Backups: nightly full (03:00), point-in-time binlog, 30-day retention, monthly restore test.
- Audit log is read-only.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `feature_flags` (= `adm_modules`) | key, name, type, on, rollout json (tenant ids / percent) | |
| `admin_users` | id, user_id, name, email, role, active, totp_secret, last_login_at | |
| `audit_logs` | see `cross/audit-log.md` | |
| `queue_health` / Horizon `failed_jobs` | name, pending, failed, rate, health | |
| `gateways` | kind, name, detail, on, mode (live/sandbox), credentials (encrypted) | |
| `backups` | id, at, size, type, status, location | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET/PATCH | `/api/v1/admin/feature-flags/{key}` | `{ on, rollout }` | flag | Super |
| CRUD | `/api/v1/admin/admin-users` | name, email, role, active | user | Super |
| GET | `/api/v1/admin/audit` | filters | paginated | Super (others: own) |
| GET | `/api/v1/admin/queues` | — | health | Super |
| POST | `/api/v1/admin/queues/{name}/retry` | — | `{ retried }` | Super |
| GET/PATCH | `/api/v1/admin/gateways/{id}` | `{ on }` | gateway | Super |
| GET/POST | `/api/v1/admin/backups` | — | backup row / started | Super |

## 7. Backend responsibilities (not visible on screen)
- Feature flags via Laravel Pennant (scope = organization) cached; middleware `feature:<key>`.
- Horizon for queues; `QueueHealthJob` snapshot every minute; alert (email/SMS to on-call) when failed > threshold.
- `BackupJob` (spatie/laravel-backup) daily 03:00 to off-site storage; `BackupMonitorJob`.
- Audit: flag toggles, admin user changes, gateway toggles, manual backups, retries.

## 8. Integrations with other modules
All modules (flags), notifications/SMS (gateways), billing (payment gateways), auth (2FA), Dashboard (jobs), `cross/audit-log.md`.

## 9. Edge cases
- Turning off a module with live data (e.g. online orders) → existing orders still viewable read-only; new ones blocked.
- Gateway credentials invalid → health check fails → toggle stays off with error.

## 10. Open questions
- Per-tenant pilot rollout UI for beta modules.
- On-call alert channel (email, SMS, Slack?).

## 11. Prototype reference
`src/portals/admin/System.jsx`, `business.js` (`adm_modules`, `adm_adminUsers`, `adm_audit`, `adm_jobs`, `adm_gateways`, `adm_backups`, `auditRow`, `ADMIN_ACTOR`).
