# টেন্যান্ট ও একাধিক আউটলেট / Tenancy & multi-outlet
**Portal:** all (pharmacy and supplier are tenants) · **Menu:** topbar outlet switcher (pharmacy), Staff → আউটলেট, Inventory → ট্রান্সফার · **Who:** owner/co-owner (all outlets), others per assignment · **Plan/add-on:** Starter 1 outlet, Pro up to 3 (admin plan) / 1 (pharmacy plan text), Enterprise unlimited + warehouse · **MVP phase:** 1 (single-outlet model with outlet_id everywhere), 2 (multi-outlet + transfers)

## 1. What it does
Separates **who owns which data**. A **tenant** (`organizations` row: a pharmacy business or a supplier business) owns its private data — stock, batches, cost, prices it charges, customers and their বাকি, sales, purchases, supplier dues, accounts, expenses, staff, attendance, salary, audit. A tenant has one or more **outlets** (shops, warehouse). **Global** data belongs to nobody's tenant: users, patients, prescriptions, doctors (BMDC), Care Cases, global medicine master, generics, manufacturers, locations, community. Cross-tenant sharing only happens through explicit features with consent or settings (Rx access, case share, stock sharing level, supplier connection, statements).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Outlet switcher (OutletSheet) | pick working outlet; owner/co-owner also "সব আউটলেট" (comparison) | select |
| Dashboard "All outlets" | per-outlet sales, invoices, collected, profit, expense, by method | compare |
| Staff → Outlets | outlet list (main, branch, warehouse), manager, address | add/edit |
| Transfers | warehouse → outlet stock moves (Enterprise) | draft → approve → dispatch → receive |

## 3. User flows
1. Owner opens app → last outlet (`main`) → switches to "সব আউটলেট" → dashboard shows Main, Mirpur 1, Central Warehouse side by side.
2. Branch manager (scope own_outlet) logs in → only Mirpur 1 data; cannot pick "সব আউটলেট" ("শুধু মালিক / সহ-মালিক সব আউটলেট দেখতে পারেন").
3. Warehouse sends 5 Box Napa to Main → transfer → stock leaves warehouse batches on dispatch, enters Main batches on receive (movements `Transfer Out` / `Transfer In`).

## 4. Business rules
- **Tenant scope column:** `organization_id` on every tenant table; **outlet scope column:** `outlet_id` on stock-bearing and money-bearing rows (batches, movements, sales, register sessions, cash entries, purchases/GRN, expenses, attendance, stock counts, transfers from/to).
- Data scope by role: all / assigned / own_outlet / own_shift (see roles-permissions). "All outlets" is read-only aggregate — selling always happens in one outlet.
- Customers and their বাকি are **tenant-wide** (shared across the tenant's outlets); credit limit per customer per tenant.
- Prices: tenant-level price list (MRP default from global master; tenant may set its own selling price within MRP); optional outlet override (open question).
- WAC (`med.cost`) per tenant medicine (prototype: one value); per-outlet WAC is an option for Enterprise.
- Patient ↔ customer: a pharmacy customer is tenant data; it may link to a global patient by phone (`customers.patient_id`) only with consent (Rx access / order). Same phone in two pharmacies = two customer rows, one patient.
- What other tenants may see of a pharmacy: stock per sharing level (`none | availability (default) | approximate | quantity`) with freshness (≤ 120 min), shop name/area/hours/delivery; never cost, never customers. Supplier sees only its own outlet book, orders, statements; demand feed shows pharmacy identity only if not hidden ("hide pharmacy identity until offer accepted").
- Platform admin sees tenant aggregates (usage, plan, billing); tenant row-level data only via time-boxed, owner-approved **Support Access** (read-only).
- Plan limits on outlets/staff/SKUs enforced on create.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `organizations` | id, type (pharmacy/supplier/partner_agency), name, owner_user_id, phone, licence, area/location_id, plan via subscriptions, status (trial/active/expired/suspended), verified_at, partner_id, support_access json | platform list = `adm_pharmacies` |
| `outlets` (= `stk_outlets`) | id, organization_id, code (main/mirpur1/warehouse), name, type (outlet/warehouse), address, location_id, lat, lng, manager_membership_id, hours, active | |
| `membership_outlets` | membership_id, outlet_id | assignment |
| `outlet_stock_summary` (= `stk_outletStock`) | organization_id, outlet_id, medicine_id, qty | materialised from batches (dashboard/transfer helper) |
| `network_profiles` (= `networkPharmacies` own row) | organization_id, outlet_id, sharing, delivery, delivery_charge, hours, open24, public | what the network sees |

Every tenant model uses a `BelongsToTenant` trait (global scope `organization_id = current`) and, where relevant, `BelongsToOutlet`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/outlets` | — | outlets in scope | auth |
| POST/PATCH | `/api/v1/pharmacy/outlets` | name, type, address, location | outlet | owner (plan limit) |
| PATCH | `/api/v1/me/outlet` | `{ outlet_id \| all }` | session | scope rules (`sessionSetOutlet`) |
| GET | `/api/v1/pharmacy/dashboard/outlets` | date | per-outlet KPIs | owner/co_owner |
| (header) | `X-Outlet-Id` on every pharmacy request | — | — | validated against membership |

## 7. Backend responsibilities (not visible on screen)
- Resolve tenant from the active membership (never from client input); `EnsureTenant` middleware sets `app('tenant')`; `EnsureOutlet` validates `X-Outlet-Id` ∈ scope.
- Global scopes on tenant models + a test that every tenant table has `organization_id` and an index starting with it.
- Cross-tenant reads only through dedicated Services (NetworkStockService applies sharing level; RxAccessService checks grants; SupplierBookService).
- Queue jobs carry `organization_id` and re-establish tenant context.
- Reports aggregate per outlet with `outlet_id` group-by; "All outlets" = sum over scope.

## 8. Integrations with other modules
Auth, roles-permissions, every pharmacy module, supplier portal (supplier tenant), stock network, community (shop identity), admin organizations & support access.

## 9. Edge cases
- Prototype (2026-11-14) runs every outlet as its own shop — see §12. Real build: `outlet_id` on batches, movements, registers and every record from day one; the prototype's swap-on-switch only stands in for query scoping.
- Prototype uses three ids for the same pharmacy: `shifa` (network/orders/cases), `ph1` (admin), `o1` (supplier outlet book) — real build: one `organizations.id` (+ outlet id), supplier's book row links to it after claim.
- Closing an outlet with stock → must transfer or write off first.
- Staff moved between outlets mid-shift → register session stays with the original outlet.

## 10. Open questions
- Outlet-level price lists and per-outlet WAC for Enterprise?
- Pro plan outlet count: 1 (pharmacy plan card) vs 3 (admin plans).
- Should a chain share one supplier ledger or one per outlet (central purchase is listed for Enterprise)?

## 11. Prototype reference
`src/lib/outlets.js` (WORK_KEYS, TAG_KEYS, `switchWork`, `stampOutlet`, `scopeRecords`, `allOf`, `batchesOf`, `outletStockOf`, `migrateOutlets`), `src/mock/store.jsx` (setState wrapper + scoped `value` on `#/pharmacy` routes), `src/portals/pharmacy/OutletGate.jsx`, `pharmacyStock.js` (`stk_outlets`, `stk_outletStock`, `stk_transfers`, `stk_createTransfer`, `stk_transferStep`), `session.js` (`session.outletId`, `outlets`, `scopeOutlets`, `sessionSetOutlet`, `ses_outletToday`), `src/ui/AppShell.jsx` (OutletSheet), `network.js` (`SHARING`, `nearbyView`, `net_settings.sharing`), `care.js` (`networkPharmacies`), `business.js` (`adm_pharmacies`, `adm_requestSupportAccess`, `adm_setSupportAccess`), `trade.js` (`supplierOutletBook`).

## 12. How multi-outlet works in the prototype (2026-11-14, real-life model)
**Each outlet is its own shop; the owner sees one shop or all together.**

| Separate per outlet | Shared by all outlets |
|---|---|
| Stock batches (number, expiry, cost), stock ledger (movements), cash drawer (register) and day close, held carts, not-sellable (quarantine) stock, POS draft | Medicine list and prices, customers (due, advance, loyalty points — earned at any outlet), suppliers and their dues, patients / prescriptions / care cases, bank and bKash accounts |

Every record carries `outletId`: sales, purchases, expenses, due collections, returns, voids, closings, cash in/out, discount overrides, adjustments, stock counts, purchase returns, expiry claims, destruction, dispensing register.

- **Outlet switch / login** → that outlet's stock and drawer come up (`switchWork`). POS, stock, purchase, stock count, returns, day close, sales history and registers show only that outlet. The POS header shows the outlet name.
- **New rows** are stamped with the outlet whose stock is loaded (`stampOutlet` inside the store's setState) — no screen has to remember it.
- **Owner / co-owner "সব আউটলেট"**: dashboard totals + outlet compare table (sales, bills, collected, due, profit, stock value, low) from live data; Stock = medicines × outlets side by side with "X-এ কম — Y থেকে ট্রান্সফার" hints; Sales history lists every bill with its outlet; P&L / Finance cover the whole business. Shop-level work pages (POS, held, returns, day close, purchase, purchase returns, expiry claims, adjustments, stock count, movements) ask "কোন আউটলেটে কাজ করবেন?" (OutletGate) — the all view is for looking, not for working.
- **Warehouse**: stock, purchases, counts and transfers, but no counter — POS / held / returns / day close point it to transfers.
- **Staff**: the switcher lists only assigned outlets (`scopeOutlets`); a cashier assigned to one outlet never sees another outlet's bills or drawer.
- **P&L engine** (`computePnl`) reads every outlet's rows and filters by its `outlet` option (default = the outlet being worked in). Customer history, patient history and loyalty points read all outlets (`allOf`).
- **Migration** (`migrateOutlets`, once): old saved rows become Main's; Mirpur 1 and the warehouse get real batches built from the old `stk_outletStock` counts (batch no / expiry copied from Main's latest batch) and Mirpur 1 an open drawer plus three of today's bills.
- Leak watch stays business-wide (owner card); each alert names the staff member.
- Gaps: WAC (`med.cost`) is one value per medicine (per-outlet WAC is an open question); a customer's due is one shared number (right for one khata — each bill still shows its outlet).

## 13. One shop or many — the app adapts (2026-11-14)
A small pharmacy with one shop must feel like a simple one-shop app; a chain gets the multi-outlet tools the moment it adds its 2nd outlet. One rule decides: `isMulti(st)` = 2+ outlets (`lib/outlets.js`; `accessOf(st).multi`).

| With ONE outlet (hidden) | Turns on by itself with the 2nd outlet |
|---|---|
| Outlet switcher in the top bar (outlet name shown as plain text) | Switcher + owner "সব আউটলেট" + "+ শাখা বা গুদাম যোগ করুন" in the switcher sheet |
| Transfers menu item (`multi: true` in menu.js), Stock "ট্রান্সফার" shortcut, "অন্য আউটলেটে" / "ট্রান্সফার" buttons | Transfers (no longer an Enterprise-locked item — the plan already limits how many outlets) |
| Outlet picker in P&L / Finance period bar, recurring-expense outlet field, attendance roster outlet picker, staff "কোন আউটলেটে" picker | All of them |
| POS outlet chip, outlet name on bills | Shown |

- **Adding an outlet:** Settings → **আউটলেট ও গুদাম** (`OutletSettings.jsx`), or the owner's link at the bottom of the outlet switcher. Name, দোকান / গুদাম, optional address and manager → `stk_addOutlet`. The new outlet starts with no stock and a closed drawer; owner and co-owner get access at once. Plan limit `OUTLET_LIMIT` = Starter 1, Pro 1, Enterprise 50 (matches the plan cards); over the limit the page says which plan is needed with a "প্ল্যান দেখুন" link.
- **One shop, opened by link:** `/pharmacy/transfers` shows "আপনার একটাই দোকান — ট্রান্সফারের দরকার নেই" with "আউটলেট যোগ করুন" (the route guard ignores `multi`; it only hides the menu item).
- **Transfer rules** (only with 2+ outlets, same page): owner / co-owner may approve their own transfer (default on, `stk_settings.transfer.ownerSelfApprove`); small transfers need no approval up to a cost value (`autoApproveBelow`, default 0 = always ask); controlled medicines always need approval.
- **Two-hands rule** (`transferRights` in pharmacyStock.js, enforced in `stk_transferStep` and used by the Transfers buttons): maker ≠ approver (needs `approve_transfer`); the source outlet sends; the destination outlet counts and receives (owner / co-owner may act for either); after dispatch only the owner / co-owner can cancel (stock goes back). Who cannot act sees who will ("…-এর কর্মী মাল গুনে বুঝে পেয়েছি দেবেন"). Each log step carries the person's name.
- **Receive by count** (`ReceiveSheet`): per medicine "পেয়েছি" prefilled with what was sent — all match = one tap. Less → reason (কম এসেছে / ভাঙা-নষ্ট / ভুল ওষুধ); what arrived goes into stock (missing comes off the latest-expiry batch), the gap is saved on the transfer (`short`) and as a `Lost` adjustment by the sender → P&L losses + owner leak watch.
- Open: Pro outlet count (plan card says 1, admin plans said up to 3) — owner decision.

## 14. New outlet + staff — who works where, who does what (2026-11-14)
**Two separate questions, two places:**
- **কে কোথায় কাজ করবে** (which outlets) — per person. Set from either side: Staff page (edit person → "কোন আউটলেটে কাজ করবে", several allowed) or Settings → আউটলেট ও গুদাম (each outlet shows its staff; "কর্মী ঠিক করুন" = one-tap chips to add / remove people). Owner and co-owner always work everywhere and are not listed.
- **কে কী করতে পারবে** (what) — per role, same in every outlet: role presets + permission switches on Staff → Roles (discount cap, return, stock adjust, view cost, approve transfer, close register …). Data scope by role: owner / co-owner all outlets; GM / manager / accountant their assigned outlets; branch manager, pharmacist, cashier, sales staff the outlet they are working in.

**Adding an outlet (owner):** Settings → আউটলেট ও গুদাম → "শাখা বা গুদাম যোগ করুন" → name, দোকান / গুদাম, address, **manager picked from the staff list** (that person gets the outlet at once) → the staff chips open for the new outlet. Until done, the outlet shows its first steps: ① কর্মী ঠিক করুন ② মাল আনুন — ট্রান্সফার or go there and buy ③ open the cash drawer before the first sale (shops only).

**Login follows the Staff page** (`findStaffUser` in session.js): role and outlets come from `stk_staff`, not the demo list. A person the owner invited (status invited) logs in with phone + OTP and becomes active; a suspended person is refused ("অ্যাকাউন্ট বন্ধ — মালিকের সাথে কথা বলুন"). Unknown outlet ids are dropped; first assigned outlet is where they land.
**Outlet switching** (`sessionSetOutlet`): staff may switch only among their assigned outlets (the switcher lists only those); owner / co-owner any, plus "সব আউটলেট".
**Store scope fix:** the pharmacy filter now also notices in-app navigation (router pushState / replaceState), so a cashier who lands on POS from the login screen sees only their outlet's numbers.

## 15. গুদামের কেনা আর পাঠানো দোকানের বিক্রি দেখে (২০২৬-১১-১৫)
- গুদাম নিজে বিক্রি করে না, তাই গুদাম খোলা থাকলে স্টক → "দোকানের চাহিদা" ট্যাব (আগের "আবার কিনতে হবে"-এর জায়গায়)। তিন ভাগ: **দোকানে পাঠান** (দোকান অনুযায়ী তালিকা → এক চাপে ট্রান্সফার, অনুমোদনের নিয়ম আগের মতো) · **সাপ্লায়ার থেকে কিনুন** (সাপ্লায়ার অনুযায়ী → এক চাপে অর্ডার) · **সব ওষুধের হিসাব** (গুদাম আর প্রতিটা দোকানে কত আছে, কত দিন চলবে)।
- হিসাব (`auto/warehousePlan.js`): প্রতিটা দোকানের বিক্রির গতি (`demand(st, shopId)`) × ~৭ দিন − দোকানের স্টক = পাঠাতে হবে (স্ট্রিপে রাউন্ড; যে দোকান আগে শেষ হবে তাকে আগে)। সব দোকানের গতি × (~২১ দিন + সাপ্লায়ার আসার দিন) + পাঠানোর পরিমাণ − গুদামের স্টক = কিনতে হবে (বক্সে রাউন্ড)।
- দুবার চাওয়া হয় না: রাস্তায় থাকা ট্রান্সফার (খসড়া / অনুমোদিত / পাঠানো) দোকানের স্টকে ধরা হয়, না-পাঠানো ট্রান্সফার গুদামের স্টক থেকে বাদ, গুদামের খোলা অর্ডার (পরিকল্পনা থেকে তৈরি অর্ডারে `outletId` থাকে) কেনা থেকে বাদ।
- আসল বিল্ড: প্রতি আউটলেটের রাতের demand টেবিল থেকে job পরিকল্পনা লেখে, গুদাম ম্যানেজার অনুমোদন দেন; মৌসুম / উৎসবের আগাম চাহিদা এখনো এই হিসাবে যোগ হয়নি (পরের ধাপ)।
- **মৌসুম আর উৎসব (২০২৬-১১-১৫):** প্রতিটা দোকানের নিজের গত বছরগুলোর বিক্রি দেখে সামনের মাসের বাড়তি (২৫%+ হলে) আর উৎসবের ক্যালেন্ডারের বাড়তি (ক্যাটাগরি অনুযায়ী) যোগ হয় — শুধু যতটুকু হিসাবের সময়ের ভেতরে পড়ে: দোকানে পাঠানোয় ~৭ দিন, গুদামের কেনায় ~২১ দিন + সাপ্লায়ারের দিন। তাই গুদাম ভিড়ের আগে মজুত করে, দোকানে পাঠানো বাড়ে ভিড় কাছে এলে। কারণ বেগুনি লেখায় (যেমন "ডিসেম্বর-এ +২৮–৩০%", "ঈদ ১২ দিন পরে")। কোড: `aheadOf`, `whyText` (auto/warehousePlan.js)।
