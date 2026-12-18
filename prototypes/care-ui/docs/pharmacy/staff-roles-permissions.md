# Staff, Roles & Outlets — স্টাফ, রোল ও আউটলেট
**Portal:** Pharmacy · **Menu:** শাখা ও স্টাফ → স্টাফ, রোল ও আউটলেট · **Routes:** `/pharmacy/staff` (tabs: স্টাফ · রোল · পারফরম্যান্স · অ্যাক্টিভিটি / অডিট) · **Who:** MGMT (owner, co_owner, general_manager, branch_manager, manager) · **Plan/add-on:** Starter 2 users / 1 outlet; Pro 8 users / 1 outlet + staff permissions; Enterprise multi-outlet + warehouse + advanced audit · **MVP phase:** 1

## 1. What it does
Manages who works in the pharmacy and what they may do. One person = one phone number (OTP login) who can work in several outlets. Each staff member gets a role preset in plain Bangla (what the role does in one line); the full permission grid sits under "Advanced". **Permission = Role + Outlet + Action + Data scope.** The page also shows each person's performance from real sales rows (bills, sales, discounts, voids, returns, overrides, attendance) and the activity/audit log of sensitive actions.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab স্টাফ | List: name, phone, role (Bangla), outlets, status (active/invited/inactive), POS mode badge (সহজ/দ্রুত) | স্টাফ যোগ |
| Invite FormDrawer | Name, mobile, role (with duty line), outlets | Invite (SMS with OTP join) |
| Staff edit DetailDrawer | Role, outlets, POS add mode (easy/fast), suspend/reactivate (ConfirmDialog) | Save |
| Tab রোল | Role cards (`ROLE_BN`, `ROLE_DUTY`, data scope `SCOPE_LABEL`); Advanced: permission switches per role (`PERMS`, sensitive marked) | Toggle permission |
| Tab পারফরম্যান্স | Period; per staff: bills, sales, discount given, voids, returns, overrides, attendance | Open detail |
| Tab অ্যাক্টিভিটি / অডিট | Audit rows (who, action, detail, time), filter | — |
| Outlets list | Outlets & warehouse (`stk_outlets`): name, type, address, manager | Add/edit (Enterprise) |

## 3. User flows
1. **Invite:** owner → স্টাফ যোগ → "Rahim, 01722-334455, ক্যাশিয়ার, Main" → server creates staff (status `invited`), sends invite SMS; Rahim logs in with phone + OTP → status `active`. Audit "Staff invited".
2. **Change role / outlets / POS mode:** edit → save → audit "Staff updated: role, outlets".
3. **Suspend:** ConfirmDialog "হ্যাঁ, বন্ধ করুন" → status `inactive` → active sessions revoked.
4. **Permission tweak:** Roles → Advanced → Pharmacist → turn on "Price override" → audit "Permission changed: Pharmacist: price_override → ON".
5. **Review:** Performance (this month) → Rahim 2 voids → open audit to see reasons.

## 4. Business rules
- **Roles (12):** owner, co_owner, general_manager, branch_manager, manager, pharmacist, accountant, inventory_manager, purchase_manager, store, cashier, sales_staff (`ROLE_LABEL` / `ROLE_BN` / `ROLE_DUTY`).
- **Data scope (`ROLE_SCOPE`):** owner/co_owner `all`; branch_manager `own_outlet`; cashier/sales_staff `own_shift`; everyone else `assigned`. Only `all` may choose "সব আউটলেট".
- **Permissions (`PERMS`, sensitive*):** price_override*, discount_cap*, below_cost*, void*, return*, stock_adjust*, view_cost*, approve_purchase, approve_transfer, approve_expense, close_register, credit_limit*, batch_change*.
- **Default matrix (`DEFAULT_PERMS`):** Owner & Co-owner all; GM all except below_cost; Branch manager all except below_cost, approve_purchase; Manager all except below_cost; Pharmacist return, discount_cap, batch_change; Accountant view_cost, approve_expense, close_register; Inventory manager stock_adjust, approve_transfer, view_cost; Purchase manager approve_purchase, view_cost; Store stock_adjust; Cashier close_register; Sales staff none.
- **Owner always allowed** (`accessOf.can`: role owner → true) and the Owner row must not be editable. ⚠ POS uses a different check (`P1_counter.can` = raw matrix) so toggling an Owner permission off blocks the owner at POS but not elsewhere — one `PermissionService` in the real build.
- **Menu gating:** `roles` (hidden), `perm` (hidden without permission), `tier` (shown locked "Upgrade"), `addon` (locked until on) — see `menu.js`.
- **Discount caps** are not per role in the matrix: Settings → POS `cashierCapPct` (Cashier) and `discountCapPct` (all other non-owner roles); owner ∞.
- **Plan limits:** user and outlet counts per plan (Starter 2 users/1 outlet, Pro 8 users/1 outlet, Enterprise multi); inviting beyond limit → upgrade prompt.
- One phone = one person across the tenant (unique); the same phone may belong to another tenant too (platform user).
- A user can't change their own role/permissions; last active owner can't be suspended.
- POS add mode per person: `easy` (confirm box every add; default for staff) or `fast` (tap = add; default for owner).
- Performance numbers from data: bills/sales by `cashier_user_id`; discounts from line+bill discount; voids from `sale_voids`; returns; overrides as cashier and as approver; attendance from attendance records.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `users` | id, phone (unique, platform), name, otp/login fields | platform-wide identity |
| `staff_members` | id, pharmacy_id, user_id, name, phone, role, status (`invited`/`active`/`inactive`), pos_mode (`easy`/`fast`), approver_pin_hash, invited_by, joined_at, counters: sales, discounts, voids, returns (cache) | unique (pharmacy_id, user_id); prototype `stk_staff` |
| `staff_outlets` | staff_member_id, outlet_id | many-to-many |
| `outlets` | id, pharmacy_id, name, type (`outlet`/`warehouse`), address, manager_staff_id, licence_no | `stk_outlets` |
| `role_permissions` | pharmacy_id, role, permission, allowed | seeded from `DEFAULT_PERMS`; prototype `stk_perms` |
| `audit_logs` | id, pharmacy_id, outlet_id, user_id, action, subject_type, subject_id, detail, before json, after json, ip, device, at | `stk_audit`; idx (pharmacy_id, at), (action) |
| `staff_invitations` | id, pharmacy_id, phone, role, outlets json, token, sms_id, expires_at, accepted_at | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/staff?status=` | — | staff list with outlets, role, pos_mode | MGMT |
| POST | `/api/v1/pharmacy/staff/invitations` | name, phone, role, outlets[] | staff (invited) (`stk_inviteStaff`) | MGMT + plan limit |
| PATCH | `/api/v1/pharmacy/staff/{id}` | role, outlets[], pos_mode, status | staff (`stk_updateStaff`) | MGMT (not self, not last owner) |
| GET | `/api/v1/pharmacy/roles` | — | roles, duty text, scope, permission matrix | MGMT |
| PATCH | `/api/v1/pharmacy/roles/{role}/permissions` | permission, allowed | matrix row (`stk_togglePerm`) | OWNERS (proposed; prototype MGMT) |
| GET | `/api/v1/pharmacy/staff/performance?period=` | — | rows | MGMT (+ `view_cost` for discount ৳?) |
| GET | `/api/v1/pharmacy/audit-logs?action=&user=&from=&to=` | — | rows | MGMT (Enterprise: advanced filters/export) |
| PUT | `/api/v1/pharmacy/staff/{id}/approver-pin` | pin | ok | self (MGMT roles) |
| CRUD | `/api/v1/pharmacy/outlets` | outlet | outlet | OWNERS, plan Enterprise for >1 |
| GET | `/api/v1/pharmacy/me/access` | — | role, plan, addons, perms, scope, outlets (`accessOf`) | self |

## 7. Backend responsibilities (not visible on screen)
- `PermissionService::can(user, permission, outlet)` used by every policy and by the `/me/access` payload; owner bypass; result cached per (tenant, role) and busted on change.
- Middleware: `EnsureOutletInScope` (request `outlet_id` must be in the user's scope), `EnsurePlan:pro`, `EnsureAddon:ai_scan`.
- Invite job (queue `sms`): `SendStaffInvite`; invitation expiry 7 days.
- Suspend → revoke Sanctum tokens of that staff for this tenant.
- Audit everything sensitive: Staff invited/updated/suspended, Permission changed, plus all POS/stock/finance audit actions written by other modules.
- Performance counters updated by listeners (`SaleCompleted`, `SaleVoided`, `SaleReturned`, override created) — or computed from rows for the period.

## 8. Integrations with other modules
Every module (policies), Session/login (OTP, `sessionLogin`), POS (caps, approvers, pos_mode), Attendance (staff list, roster), Settings (plan limits), Admin (plan prices in `adm_fees`).

## 9. Edge cases
- Staff in two tenants (works at two pharmacies) → separate staff_members rows; tenant switcher at login.
- Removing an outlet from a cashier with an open register session → block until closed.
- Role changed mid-shift → new permissions apply on next request (cache bust).
- Invite to a phone already active in this tenant → error "আগে থেকেই আছেন".

## 10. Open questions
- Who may edit the permission matrix — owner only?
- Per-person permission overrides (not just per role)?
- Manager PIN: per approver PIN stored on staff, or OTP to owner? (demo PIN 1234 for everyone).
- Exact user/outlet limits per plan (PLANS text vs Admin fee table).

## 11. Prototype reference
- Files: `src/portals/pharmacy/Staff.jsx` (tabs, `Performance`, staff edit drawer, invite form), `menu.js` (role lists `MGMT`, `ALL`, `SELLERS`, `BACK`, `PURCHASE`, `INVENTORY`, `CLINICAL`, `MONEY`, `OWNERS`), `P1_counter.js` (`permRole`, `roleCap`, `useCounter`).
- Slices: `session.js` (`ROLE_LABEL`, `ROLE_BN`, `ROLE_DUTY`, `ROLE_SCOPE`, `SCOPE_LABEL`, `PERM_ROLE`, `accessOf`, `scopeOutlets`, `staffOfSession`, `posModeOf`, `ensureDemoStaff`, `DEMO_USERS`), `pharmacyStock.js` (`PERMS`, `DEFAULT_PERMS`, `ROLES`, `PLANS`, `stk_inviteStaff`, `stk_updateStaff`, `stk_togglePerm`, `stk_log`).
- Demo users: 12 (`DEMO_USERS`, OTP 123456), staff U1–U16.
- Inconsistency: `pharmacySales.js` still exports an old `ROLES` table (Cashier cap 10, Manager 20, Owner ∞) that disagrees with Settings caps (cashier 5, others 10).

- **Outlets (2026-11-14):** the outlets set here are what the person gets at login (`findStaffUser`); invited staff become active on first OTP login; suspended staff cannot log in; staff switch only among assigned outlets. With one outlet the outlet picker is hidden (everyone works there). The same assignment can be done per outlet from Settings → আউটলেট ও গুদাম. See cross/tenancy-multi-outlet §14.

- **Staff profile (2026-11-14):** route `/pharmacy/staff/:id` (`StaffProfile.jsx`), opened from the staff list card, the performance tab and Reports → কর্মী. Shows who (role + duty line, phone, outlets, data scope, joined, rank in sales among the visible team), period chips (আজ / ৭ দিন / এই মাস / গত মাস), sales, bills, avg bill, items per bill, profit (view_cost) or credit sales, discounts, voids, returns, day-close cash short/over, no-Rx sales, last-7-days bars, sales by outlet, this month attendance + salary so far, leak-watch alerts for this person ("তথ্য, অভিযোগ নয়"), recent bills, what the role may do, recent activity; "পদ, আউটলেট বদলান" opens the edit sheet. A manager sees only staff of their outlets.
- **One calculation (2026-11-14):** `staffStats.js` feeds Staff → পারফরম্যান্স, Reports → কর্মী and the profile: real sales / voids / returns / overrides / closings / dispensing rows + staff history events (same as leak watch); doctor fees excluded (`pharmacyTotalOf`); bills matched by `cashierId` (new bills store the staff id; names repeat). Reports no longer shows the old static discount / void / return counters. Day close now saves who closed it (`closedBy`, `closedById`).

- **Staff profile v2 (2026-11-14, better than the CRM staff-performance page):** tabs সারসংক্ষেপ · বিক্রি ও কাজ · হাজিরা ও বেতন · কাজের লগ ও অনুমতি. Periods আজ / ৭ দিন / ৩০ দিন / এই মাস / গত মাস / তারিখ বাছুন. Overview: monthly **sales target** (owner / managers set it on the profile, saved as `stk_staff[].target`; progress bar + "on pace / behind" by day of month), KPIs with **▲▼ vs the same length before**, **team comparison** (avg bill, items per bill, discount rate, void rate vs the average of people who sold; green / amber), 7-day bars, leak-watch alerts for the person. Sales & work: every number opens the list behind it (**drill-down**: bills, credit, voids → Sales history `?staff=<id>[&period=due|void]` with an "শুধু X-এর বিল" chip; returns, day close, registers), breakdowns: payment method, busy hours (Bangla সকাল / দুপুর / বিকাল / সন্ধ্যা / রাত), top medicines, named-customer share, Rx bills, by outlet, recent bills. Attendance & pay: shifts, present, late (minutes), absent, basic + allowance − deductions − advance = due so far. Activity & access: last 30 audit rows + what the role may do. The owner's own profile has no role edit. Calculation: `staffDetail` / `rangeOf` / `prevRange` in staffStats.js.

- **Profile activity log (2026-11-14, modelled on the admin profile activity tab):** tabs now সারসংক্ষেপ · বিক্রি ও কাজ · হাজিরা ও বেতন · **কাজের লগ** · **অনুমতি** (log and access split). কাজের লগ = `staffActivity(st, u)` in staffStats.js — one list from every record (bills, voids, returns, discount/void overrides, day closes, cash in/out, due collections, stock adjustments, counts, purchases, purchase returns, expiry claims, transfer steps, no-Rx / controlled dispensing, audit rows incl. logins, older staff history). Category tabs with counts: বিক্রি · বাতিল ও ফেরত · ছাড় ও দাম বদল · ক্যাশ · স্টক ও কেনা · প্রেসক্রিপশন · লগইন ও সেটিং; from / to dates, search, "শুধু নজর দেওয়ার মতো", reset; grouped by day (আজ / গতকাল / date pill + count); row = icon, title, category / severity (নজর দিন / জরুরি) / outlet badges, detail, time; tap → details drawer with "রেকর্ডটা খুলুন". 25 at a time + "আরও দেখুন". Void count on the KPI cards uses the same rule (audit-only voids included).
- **Who did it (2026-11-14):** every new record now saves `by` + `byId` automatically (stampOutlet), and every login writes an audit row (`Login`, outlet, role).
