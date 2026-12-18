# অডিট লগ / Audit log
**Portal:** Pharmacy (Staff/Settings → অডিট), Admin (সিস্টেম → অডিট লগ), Community (মডারেশন → সিদ্ধান্তের লগ), Fees (কী কী বদলেছে) · **Who:** owner / MGMT (tenant log), Super Admin (platform log), moderators · **Plan/add-on:** basic in all plans; "Advanced audit" listed for Enterprise · **MVP phase:** 1

## 1. What it does
Answers "কে, কখন, কী বদলেছে" for every sensitive action. Two scopes: **tenant audit** (one pharmacy/supplier sees only its own: register open, discount above cap, void, stock adjustment, permission changes, customer terms, offline oversell…) and **platform audit** (admin actions: verification, merges, support access, fee changes, coupon creation, protocol publish…). Audit rows are append-only.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Pharmacy audit list | who, action, detail, time; filters by person/action/date | export CSV |
| Admin System → অডিট লগ | actor, action, target, time | filter / export |
| Admin Fees → কী কী বদলেছে | fee diff rows | view |
| Community moderation log | decision, reason, post, note | view |
| Overrides (POS) | `sales_overrides` rows in Staff activity | view |

## 3. User flows
1. Cashier voids INV-1038 with reason "ভুল কাস্টমার" → `SaleVoided` → audit row `{ who: Rahim, action: Void, detail: "INV-1038 ভুল কাস্টমার — ৳210" }`.
2. Support asks access to a pharmacy (`adm_requestSupportAccess`, 1/2/24 h + reason) → platform audit; owner allows → tenant + platform audit; expiry → "Support Access মেয়াদ শেষ".
3. Admin saves fees → one `adm_feeLog` + one `adm_audit` row listing all changes.

## 4. Business rules
Mandatory audit events (minimum):
- **Tenant:** login/outlet switch, register open/close/cash in-out, discount above cap, price override, below-cost sale, batch change, credit over limit, void, sales return, stock adjustment (reason), quarantine/release/destroy (witness), stock count post (গরমিল), transfer steps, purchase approve, short-expiry accept with reason, supplier payment, customer terms change, expense approve/reject, account transfer, drawings/capital, salary pay, permission toggle, staff invite/update/remove, plan/add-on change, settings change, offline oversell, care fee waiver, case shared.
- **Platform:** verification decision (+reason), submission decision (approve/merge/private/reject), global medicine edit/merge, MRP apply, category merge, area approve/merge, duplicate link, claim decision, referral reward, coupon/credit, SMS top-up, invoice mark paid, fee settings, plan/add-on edit, protocol draft/submit/approve/reject/rollback, safety rule change, AI provider toggle, prompt version, dispute/refund/settlement decisions, partner commission approve, payout, support access, announcement publish, admin user change, gateway toggle, module toggle, backup, community moderation decisions, bans.
- Row = actor (user id + display "Nadia Islam (Super Admin)"), action key + Bangla text, target type/id/label, before/after json (where useful), ip, user agent, organization_id (tenant rows), at.
- Never store OTP, PIN or full card/bKash numbers in audit (mask).
- Retention: tenant 2 years (DGDA records are separate and kept per law), platform 5 years. Rows cannot be edited or deleted by any UI.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `audit_logs` | id, scope (tenant/platform/community), organization_id (null for platform), outlet_id, actor_type, actor_id, actor_label, action, detail, target_type, target_id, target_label, before json, after json, ip, ua, created_at | partition by month; index (organization_id, created_at), (target_type, target_id); append only (no updated_at) |
| `permission_overrides` | see roles-permissions | linked by audit_log_id |
| `fee_setting_changes` | see plans-addons-fees | |
| `moderation_decisions` | see community docs | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/audit` | who, action, from, to, outlet | paginated | owner/co_owner/MGMT |
| GET | `/api/v1/pharmacy/audit/export` | same | CSV | owner |
| GET | `/api/v1/admin/audit` | actor, action, target, from, to | paginated | Super Admin |
| (internal) | `AuditService::log()` | — | — | — |

## 7. Backend responsibilities (not visible on screen)
- `AuditService::log(action, target, detail, before, after)` called from Services (not controllers), inside the same DB transaction as the change.
- Model observers for settings/permission tables; explicit calls for business events.
- Platform admin "Support Access" is time-boxed read-only: middleware `SupportAccess` checks `until`, writes an audit row per request batch.
- Prune job none (append-only); archive older partitions to cold storage monthly.

## 8. Integrations with other modules
Every module; reports (staff activity: discounts, voids, returns), community moderation, fees, admin support.

## 9. Edge cases
- Bulk actions (bulk SMS, price update of 200 items) → one audit row with count + ref to the batch record.
- System actor (jobs, AutoRunner) → actor_type `system` with job name.
- Offline actions → audit time = device time, plus received time.

## 10. Open questions
- "Advanced audit" for Enterprise — what is extra (before/after diffs, IP, export, retention)?
- Should the owner be able to see platform support access rows for their tenant? (assumed yes).

## 11. Prototype reference
`pharmacyStock.js` (`stk_audit`, `pushAudit`, `stk_log`), `pharmacySales.js` (`sales_audit`, `auditRow`, `sales_overrides`, `recordDiscountOverride`, `sales_voids`), `business.js` (`adm_audit`, `auditRow`, `ADMIN_ACTOR`, all `adm_*` actions with `audit` option of `bizAdd/bizUpdate/bizRemove/bizSet`), `fees.js` (`adm_feeLog`), `communityPlus.js`/`community.js` (moderation log), `src/portals/admin/System.jsx` (tab audit).
