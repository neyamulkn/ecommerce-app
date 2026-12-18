# রোল ও অনুমতি / Roles & permissions
> 2026-11-16: what each permission shows / hides on the homes, and how the real build checks it with the core project's `useCan` / `<Can>` (never by role name): [ui-by-permission.md](ui-by-permission.md).
**Portal:** all · **Menu:** Pharmacy → শাখা ও স্টাফ → স্টাফ, রোল ও আউটলেট (`/pharmacy/staff`); Admin → সিস্টেম → অ্যাডমিন ও ভূমিকা · **Who:** owner / co-owner edit; everyone is checked · **Plan/add-on:** Staff permission editing = Pro ("সব রিপোর্ট + Staff permission") · **MVP phase:** 1

## 1. What it does
Decides **what a signed-in person may see and do**. For a pharmacy: **Permission = Role + Outlet + Action + Data scope** (chat 16). Menus hide items the role should not see, lock items the plan / add-ons do not include (shown with "আপগ্রেড"), and sensitive counter actions (price override, discount above cap, void…) need the permission or a manager PIN/OTP override that is audited.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Staff → Roles tab | Role list with duty text (`ROLE_DUTY`) and data scope | view |
| Staff → Permissions matrix | 12 roles × 13 permission keys toggles | toggle (owner) |
| AppShell menu / bottom nav | Hidden (role/perm) or locked (tier/addon) items | tap locked → plan sheet |
| LockedPage / `lockedView` | Page-level gate with feature preview (e.g. Transfers) | "প্ল্যান দেখুন" |
| Manager override (PinModal) | Approve an action over the cashier's limit: reason + PIN/OTP | "অনুমতি দিন" |
| Admin → System → অ্যাডমিন ও ভূমিকা | Admin users and roles | add / deactivate |

## 3. User flows
1. Owner opens Staff → Permissions → toggles `discount_cap` for Cashier → saved to tenant override → access cache busted → cashier's POS reflects it on next request.
2. Cashier gives 12% when cap is 5% → POS asks for override → manager enters PIN/owner OTP + reason → sale saved with `sales_overrides` row + audit "Discount above cap".
3. Pharmacist opens Transfers on Pro plan → locked page with preview → "প্ল্যান দেখুন" → owner-only upgrade (non-owner sends "আপগ্রেড রিকোয়েস্ট" to the owner).
4. Branch manager switches outlet → only own outlet offered; "সব আউটলেট" only for scope `all`.

## 4. Business rules
**Pharmacy roles** (`session.role` → permission key = capitalised, e.g. `sales_staff` → `Sales_staff`):

| Role | Bangla | Duty | Data scope |
|---|---|---|---|
| owner | মালিক | সব আউটলেট ও সম্পূর্ণ ব্যবসা | all |
| co_owner | সহ-মালিক | অনুমোদিত কাজ, সব আউটলেট দেখেন | all |
| general_manager | জেনারেল ম্যানেজার | একাধিক আউটলেট | assigned |
| branch_manager | ব্রাঞ্চ ম্যানেজার | নির্দিষ্ট আউটলেট — স্টাফ, শিফট, দিনশেষ | own_outlet |
| manager | ম্যানেজার | দৈনন্দিন কাজ ও অনুমোদন | assigned |
| pharmacist | ফার্মাসিস্ট | ওষুধ, প্রেসক্রিপশন, ডিসপেন্সিং | assigned |
| accountant | হিসাবরক্ষক | হিসাব, খরচ, পাওনা-দেনা, রিপোর্ট | assigned |
| inventory_manager | ইনভেন্টরি ম্যানেজার | স্টক, ব্যাচ, মেয়াদ, অ্যাডজাস্টমেন্ট | assigned |
| purchase_manager | পারচেজ ম্যানেজার | পারচেজ, সাপ্লায়ার, অর্ডার | assigned |
| store | স্টোর / পারচেজ | গুদাম, মাল বুঝে নেওয়া, পারচেজ | assigned |
| cashier | ক্যাশিয়ার | POS, ক্যাশ, নিজের শিফট | own_shift |
| sales_staff | সেলস স্টাফ | POS ও কাস্টমার সার্ভিস | own_shift |

**Permission keys** (`PERMS`, sensitive = needs override + audit when missing):
`price_override`★, `discount_cap`★, `below_cost`★, `void`★, `return`★, `stock_adjust`★, `view_cost`★, `approve_purchase`, `approve_transfer`, `approve_expense`, `close_register`, `credit_limit`★ (credit sale above limit), `batch_change`★ (non-FEFO batch at POS).

**Default matrix** (`DEFAULT_PERMS`): Owner, Co_owner = all. General_manager, Manager = all except `below_cost`. Branch_manager = all except `below_cost`, `approve_purchase`. Pharmacist = `return`, `discount_cap`, `batch_change`. Accountant = `view_cost`, `approve_expense`, `close_register`. Inventory_manager = `stock_adjust`, `approve_transfer`, `view_cost`. Purchase_manager = `approve_purchase`, `view_cost`. Store = `stock_adjust`. Cashier = `close_register`. Sales_staff = none. **Owner always passes** (`can()` returns true for owner).

**Menu role groups** (`pharmacy/menu.js`): MGMT = owner, co_owner, general_manager, branch_manager, manager; SELLERS = MGMT + pharmacist, cashier, sales_staff; BACK = MGMT + store, inventory_manager, purchase_manager; PURCHASE = MGMT + store, purchase_manager; INVENTORY = MGMT + store, inventory_manager; CLINICAL = MGMT + pharmacist; MONEY = MGMT + accountant; OWNERS = owner, co_owner. Settings & Business Planner = OWNERS only.

**Gating fields on a menu item:** `roles` → hidden; `perm` → hidden; `tier: 'pro'|'enterprise'` → locked (PLAN_RANK starter 0 < pro 1 < enterprise 2); `addon` → locked. Server must enforce the same (UI hiding is not security).

**Counter caps:** `stk_settings.pos.discountCapPct` (10) for managers/pharmacists, `cashierCapPct` (5) for cashiers, minimum-margin rule, `negativeStock` off. Over cap → override.

**Organisation portals — one shared model (built: `src/mock/slices/orgStaff.js`):** ORGANISATION → MEMBER (own phone + OTP) → ROLE (ready-made, plain duty text) → permissions + data scope. The portal passes `org` to AppShell, which then gates menus / bottom nav / routes with `orgAccess` (same `roles` / `perm` item fields as the pharmacy). The owner may switch only a few sensitive permissions per role (`TOGGLABLE`); some jobs are locked to one role and can never be given away (`LOCKED_PERMS`). Each portal has "স্টাফ ও অনুমতি" (`ui/OrgStaffPage.jsx`): members (role select, বন্ধ/চালু, MR shops), role cards with the switches; the profile sheet shows who is signed in and (demo) lets you view as another member.

| Portal | Roles (default perms) | Data scope / locked |
|---|---|---|
| Supplier | মালিক (all) · অফিস / হিসাব (finance, view_cost, demand, take_order, collect, dispatch, stock, messages, all_shops) · এলাকা ম্যানেজার (demand, take_order, collect, dispatch, messages, team, all_shops) · MR (demand, take_order, collect, messages) · ডেলিভারি (collect, route) · গুদাম (stock, dispatch) | MR = own shops (`member.outlets` → `shopsInScope`): home, collect round, take order, messages, orders; delivery = own route stops + own cash; money stats / day summary only with `finance`; dispatch button only with `dispatch` |
| Doctor | ডাক্তার (all) · রিসেপশন / সহকারী (queue, schedule, fees, followups) · নার্স (queue, vitals) | `rx` locked to the doctor (menu, bottom-nav primary, header button); `history` (Patients) doctor only unless switched on; staff get a simple home (`StaffHome`) |
| Lab / diagnostic / ambulance | মালিক (all) · রিসেপশন (accept, money) · টেকনোলজিস্ট (sample) · প্যাথলজিস্ট (sample, sign_report) · ড্রাইভার (calls) | Booking steps carry a perm (`NEXT_STEP.perm`): গ্রহণ = accept, নমুনা / ল্যাবে = sample, "রিপোর্ট যাচাই করে সই দিন" = `sign_report` locked to pathologist / owner; others see "পরের ধাপ: …-এর কাজ"; home "to do" shows only your steps |

Not needed: patient (family access already), community (moderators / verified badges already).

**Other portals:** doctor `type` (provider cannot issue Rx — enforced server side on `issueRx`); partner + assistant; admin roles Super Admin (all), Support (orgs read, tickets, support access request), Medicine Curator (medicine master, categories, MRP, submissions, AI protocols draft), Finance (billing, invoices, coupons, credits, settlements, payouts). Clinical review of triage protocols requires a clinician reviewer (not the author).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `roles` (static seed) | key, label_en, label_bn, duty_bn, scope | platform constants |
| `permissions` (static) | key, label, sensitive | 13 keys above |
| `role_permissions` | organization_id, role_key, permission_key, allowed | tenant overrides on top of defaults |
| `memberships` | role, outlet_ids, status, pos_mode | see auth-otp |
| `permission_overrides` (= `sales_overrides`) | organization_id, outlet_id, at, requested_by, approver_id, role, reason, kinds[], discount_pct, cap, amount, invoice_id | audit of every override |
| `admin_users` | id, user_id, role, active, totp_secret | platform scope |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/me/access` | — | `{ role, plan, addons, perms, scope, outlets }` | auth |
| GET | `/api/v1/pharmacy/roles` | — | roles + defaults + overrides | MGMT |
| PATCH | `/api/v1/pharmacy/roles/{role}/permissions` | `{ permission, allowed }` | matrix | owner/co_owner (`stk_togglePerm`) |
| POST | `/api/v1/pharmacy/overrides` | `{ kinds[], reason, approver_phone, pin\|otp, invoice_draft_ref }` | `{ override_token, expires_in }` | any seller (approver must hold the perm) |
| GET | `/api/v1/admin/admin-users` / POST / PATCH `{id}` | name, email, role, active | rows | Super Admin |

## 7. Backend responsibilities (not visible on screen)
- Policies per resource (`SalePolicy::void`, `StockPolicy::adjust`, `PurchasePolicy::approve`, `ExpensePolicy::approve`, `RegisterPolicy::close`, `ReportPolicy::viewCost`…) call `AccessService::can($perm)`.
- Middleware `EnsurePlan:pro`, `EnsureAddon:ai_care`, `EnsureRole:MGMT` on route groups mirror the menu gating.
- Data scope applied in query scopes: `own_shift` → cashier sees only sales where `cashier_id = me` and `register_session_id` = their open shift; `own_outlet` / `assigned` → `whereIn(outlet_id, access.outlets)`.
- Cost / profit fields stripped from API Resources unless `view_cost`.
- Override tokens are one-time, 5-minute, bound to the cart hash; the sale endpoint re-checks.
- Audit every permission change ("Permission changed: Cashier.discount_cap → on") and every override.
- Cache access per membership; bust on `RolePermissionChanged`, `MembershipUpdated`, `PlanChanged`, `AddonToggled`.

## 8. Integrations with other modules
POS (caps, override), Sales (void/return), Stock (adjust), Purchase (approval), Finance (expense approval), Day close (close register), Reports/P&L (view_cost), Transfers (approve), AppShell menus (all portals), `cross/plans-addons-fees.md` (tier/add-on), `cross/audit-log.md`.

## 9. Edge cases
- Owner demotes themselves → blocked: at least one owner per organization.
- Role permission turned off while a cashier has an override pending → override still checked against the approver, not the requester.
- Staff assigned to an outlet that is later closed → membership loses that outlet; if none left, status `inactive`.
- Older tenants missing new role rows → server fills defaults (prototype `ensureDemoStaff`).

## 10. Open questions
- Per-outlet different role for one person (manager in Mirpur 1, cashier in Main)? Prototype has one role per person.
- Expense approval limit (`fin_settings.approvalLimit`) per role or global?
- Can co-owner change plan / billing (prototype: owner only for plan)?

## 11. Prototype reference
`src/mock/slices/session.js` (`ROLE_LABEL`, `ROLE_BN`, `ROLE_DUTY`, `ROLE_SCOPE`, `PERM_ROLE`, `accessOf`, `scopeOutlets`, `PLAN_RANK`), `src/mock/slices/pharmacyStock.js` (`ROLES`, `PERMS`, `DEFAULT_PERMS`, `stk_perms`, `stk_togglePerm`), `src/portals/pharmacy/menu.js` (role groups, tier/addon/perm), `src/ui/AppShell.jsx` (`gate()`, LockedPage, plan sheet), `src/ui/overlays/helpers.jsx` (`PinModal`), `sales_overrides` / `recordDiscountOverride` (pharmacySales).

## আপডেট ২০২৬-১১-১৫: সব পোর্টালে এক রোল-ব্যবস্থা (gofly-app-এর মতো প্রসেস, সহজ UI)
- **এক ক্যাটালগ** `src/lib/permCatalog.js`: প্রতি পোর্টালে ৩–৪টা ভাগ (মেনুর মতো — বিক্রি, টাকা ও হিসাব, স্টক, কেনা… / চেম্বার, রোগী, টাকা / অর্ডার, টাকা, স্টক, টিম / অ্যাডমিন: প্রতিষ্ঠান ও যাচাই, ওষুধ ও কন্টেন্ট, টাকা, রিপোর্ট ও সিস্টেম), প্রতিটায় ২–৭টা সহজ বাংলা কাজ; `risky` = লাল "টাকার ঝুঁকি" (লগে যায়), `locked` = কখনো দেওয়া যায় না (প্রেসক্রিপশন শুধু ডাক্তার, রিপোর্টে সই শুধু প্যাথলজিস্ট)। কী-গুলো আগের অনুমতির কী-ই, তাই আগের কিছু ভাঙেনি।
- **এক স্ক্রিন** `src/ui/RolesManager.jsx`: রোলের কার্ড (নাম, কাজ, "এই রোল পারবে: …" এক লাইনে, কতটা অনুমতি — দাগে, কতজন, কটা টাকার ঝুঁকি) → চাপলে সহজ এডিটর (ভাগে ভাগে সুইচ, প্রতি ভাগে "সব চালু / সব বন্ধ" আর ২/৭ গোনা, ওপরে এক লাইনে কী পারবে, ঝুঁকির কাজ লাল বক্সে)। **নতুন রোল**: নাম + "কার মতো শুরু করবেন?" — মেনু আর কোন দোকানের তথ্য দেখবে সেই রোলের মতো, অনুমতি নিজের মতো। কেউ না থাকলে নিজের রোল মোছা যায়।
- **কোথায়:** ফার্মেসি → কর্মী → "রোল ও অনুমতি"; ডাক্তার → সহকারী ও অনুমতি, সাপ্লায়ার / ডায়াগনস্টিক → স্টাফ ও অনুমতি (`ui/OrgStaffPage.jsx` — কর্মী / রোল ও অনুমতি দুই ট্যাব); অ্যাডমিন → নতুন "টিম ও রোল" (প্ল্যাটফর্মের কর্মী + রোল; ডেমোতে অ্যাডমিন মেনু এখনো আটকায় না)।
- **লগইন:** নিজের বানানো রোলের কর্মী ঢুকলে মেনু আর ডেটার সীমা আসে মূল রোল থেকে, অনুমতি আসে নিজের রোলের সুইচ থেকে (`findStaffUser` → `session.customRole`, `accessOf`, `orgAccess`)। POS এখন একই `accessOf` থেকে অনুমতি পড়ে (আগে শুধু সেভ করা বদল পড়ত — ঠিক করা হয়েছে)। কর্মীর নাম দেখাতে `staffRole()` (প্রোফাইল, হাজিরা, রিপোর্ট)।

**Showing the role (2026-11-15 check):** `accessOf(s).roleBn / roleEn` = the custom role's own name when one is set ("সিনিয়র ক্যাশিয়ার"), else the built-in label — the shell badge, the POS user chip and the login toast use it. For any staff row use `staffRole(s, key)` (name + resolved permissions); never read `stk_perms[role]` alone (it misses defaults and custom roles — Stock adjustment had this bug).
