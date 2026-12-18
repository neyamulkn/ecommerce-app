# NKPharmix — product overview (prototype → Laravel 12 + React 19)

## 1. What the product is
NKPharmix is a **Bangladesh pharmacy SaaS** (POS, স্টক, কেনা, বাকি, হিসাব) that grows into a **health network**: pharmacies, doctors (incl. rural providers — পল্লী চিকিৎসক), patients and families, suppliers/distributors, field partners and a public Health Community, all run by one Platform Admin.

Two principles shape the backend:
- **Tenant-private business data.** Each pharmacy's stock, prices, cost/profit, customers' বাকি, accounts, staff and audit are private to that pharmacy (tenant) and its outlets. Suppliers see only their own book. See `cross/tenancy-multi-outlet.md`.
- **Global health identity.** A patient, a prescription (Rx), a doctor (BMDC) and a Care Case are global records. Access to them is granted by consent (Rx code / QR / phone + OTP "Allow once", booking consent, order with Rx). See `cross/care-case.md`.

Safety rules that are product law (never break them in code): AI never diagnoses, prescribes or finishes a sale; fixed red-flag rules run before AI; provider cannot issue an Rx (only "পরামর্শ"); stock rises only on purchase / goods receive / opening / approved stock-in; every adjustment has a reason; no wallet (payments Cash / bKash / Nagad / Card / gateway; patient credit only from refunds); one platform fee per booking; doctors never earn on medicine sales; no bidding on doctor fees.

## 2. Portals and who uses them
| Portal | Route prefix | Users | Device reality | Auth in prototype |
|---|---|---|---|---|
| Public landing | `/`, `/for/:role`, `/portals`, `/tour` | Anyone | Phone browser | none |
| Pharmacy | `/pharmacy/*` | Owner and 11 staff roles | Android phone at counter, desktop/thermal printer | Phone + OTP (`/login`), setup wizard (`/onboarding`) |
| Doctor (incl. rural provider) | `/doctor/*` | Physician, specialist, পল্লী চিকিৎসক | Phone in chamber, laptop for video | Account switcher only (d1/d2/p1) |
| Patient | `/patient/*` | Patient + family members (guardian) | Phone (phone-frame layout) | Member switcher only |
| Supplier | `/supplier/*` | Distributor owner, MR/sales rep, zone manager, office | Phone (MRs in the field) | none (demo = supplier 1) |
| Partner | `/partner/*` | Field sales agent + assistant agents | Phone | none (demo = ptn1) |
| Platform Admin | `/admin/*` | Super Admin, Support, Medicine Curator, Finance | Desktop | none (demo = Nadia Islam) |
| Health Community | `/community/*` | Any logged-in identity (patient, verified doctor, verified pharmacy, supplier, partner) | Phone | identity key `com_me` |

## 3. Roles per portal
- **Pharmacy (tenant roles, `session.role`)**: owner, co_owner, general_manager, branch_manager, manager, pharmacist, accountant, inventory_manager, purchase_manager, store, cashier, sales_staff. Permission = Role + Outlet + Action + Data scope. Full matrix: `cross/roles-permissions.md`.
- **Doctor portal**: `doctors.type` = physician | specialist | provider. Provider: no Rx issue, recommendation only, assisted video.
- **Patient**: account holder + family members (`patients.guardian`, max 5 on Care plan).
- **Supplier**: owner, office/finance, MR / Sales Rep, Zone Manager, delivery (from `supplierTeam.role`).
- **Partner**: partner (territory owner) + assistant agent (`ptn_team`).
- **Admin**: Super Admin, Support, Medicine Curator, Finance (`adm_adminUsers.role`) + community moderator duty.
- **Community**: patient / verified doctor / verified pharmacy / supplier / partner / community-only member; badges, trust, strikes.

## 4. Plans and add-ons (summary — details in `cross/plans-addons-fees.md`)
| Audience | Plans | Price source |
|---|---|---|
| Pharmacy | Starter · Pro · Enterprise | `adm_fees.prices.pharmacy_*` (৳500 / ৳1000 / ৳1500 demo) |
| Doctor | ফ্রি · ডাক্তার প্রো | `prices.doctor_pro` (৳999) |
| Provider | ফ্রি · প্রোভাইডার প্লাস | `prices.provider_plus` (৳299) |
| Patient | Free · Plus · Care (family 5) | `prices.patient_plus` / `patient_care` (৳99 / ৳299) |
| Supplier | free + "Supplier Demand Insights" add-on (Pro badge) | `adm_addons.sup_insights` (৳1500) |

Pharmacy add-ons: `ai_scan`, `ai_care`, `sms`, `learning`, `ai_business`, `accounting` (+ admin-only `whatsapp`, `sup_insights`). Menu items carry `tier` (locked + Upgrade) and `addon` (locked until on); `roles` / `perm` hide items.

## 5. Module map
Phase: **1** = MVP pharmacy core (sell, stock, buy, customers, money basics) + platform essentials; **2** = network & Pro (suppliers, partner, online orders, Rx inbox, offline POS, staff ops); **3** = care platform (doctor, patient, AI care, community, marketplace, AI business).

| Portal | Module | Doc | Phase |
|---|---|---|---|
| Cross | Auth (phone + OTP) | [cross/auth-otp.md](cross/auth-otp.md) | 1 |
| Cross | Roles & permissions | [cross/roles-permissions.md](cross/roles-permissions.md) | 1 |
| Cross | Core reuse — copied core utils (currency, dates, translation keys), stand-ins for AuthContext / settings / useTranslate, language speed plan | [cross/core-reuse.md](cross/core-reuse.md) | 1 |
| Cross | UI by permission — few menus, key cards, show / hide by permission key; real build checks with core `useCan` | [cross/ui-by-permission.md](cross/ui-by-permission.md) | 1 |
| Cross | Tenancy & multi-outlet | [cross/tenancy-multi-outlet.md](cross/tenancy-multi-outlet.md) | 1 |
| Cross | Plans, add-ons, platform fees | [cross/plans-addons-fees.md](cross/plans-addons-fees.md) | 1 (plans) / 3 (booking fees) |
| Cross | Notifications & SMS | [cross/notifications-sms.md](cross/notifications-sms.md) | 1 |
| Cross | Audit log | [cross/audit-log.md](cross/audit-log.md) | 1 |
| Cross | Search & bilingual names | [cross/search-names.md](cross/search-names.md) | 1 |
| Cross | UI kit & overlays | [cross/ui-kit.md](cross/ui-kit.md) | 1 |
| Cross | Files & uploads | [cross/files-uploads.md](cross/files-uploads.md) | 1 |
| Cross | Offline POS | [cross/offline-pos.md](cross/offline-pos.md) | 2 |
| Cross | AI care engine | [cross/ai-care-engine.md](cross/ai-care-engine.md) | 3 |
| Cross | Care Case | [cross/care-case.md](cross/care-case.md) | 3 |
| Pharmacy | Dashboard | [pharmacy/dashboard.md](pharmacy/dashboard.md) | 1 |
| Pharmacy | POS (নতুন বিক্রি) | [pharmacy/pos.md](pharmacy/pos.md) | 1 |
| Pharmacy | Sales history | [pharmacy/sales-history.md](pharmacy/sales-history.md) | 1 |
| Pharmacy | Returns & exchange | [pharmacy/returns-exchange.md](pharmacy/returns-exchange.md) | 1 |
| Pharmacy | Held sales | [pharmacy/held-sales.md](pharmacy/held-sales.md) | 1 |
| Pharmacy | Customers, dues, loyalty | [pharmacy/customers-dues-loyalty.md](pharmacy/customers-dues-loyalty.md) | 1 (loyalty 2) |
| Pharmacy | Register / day close (দিনশেষ) | [pharmacy/day-close-register.md](pharmacy/day-close-register.md) | 1 |
| Pharmacy | Shift handover (শিফট বদল) | [pharmacy/shift-handover.md](pharmacy/shift-handover.md) | 1 |
| Pharmacy | Finance (হিসাব) | [pharmacy/finance.md](pharmacy/finance.md) | 1 |
| Pharmacy | Profit & loss | [pharmacy/profit-loss.md](pharmacy/profit-loss.md) | 1 |
| Pharmacy | Reports | [pharmacy/analytics.md](pharmacy/analytics.md) | 1 |
| Pharmacy | DGDA registers | [pharmacy/registers.md](pharmacy/registers.md) | 1 |
| Pharmacy | Staff, roles, outlets | [pharmacy/staff-roles-permissions.md](pharmacy/staff-roles-permissions.md) | 1 |
| Pharmacy | Attendance, shifts, salary | [pharmacy/attendance-salary.md](pharmacy/attendance-salary.md) | 2 |
| Pharmacy | Settings | [pharmacy/settings.md](pharmacy/settings.md) | 1 |
| Pharmacy | AI business assistant + planner | [pharmacy/assistant-ai-business.md](pharmacy/assistant-ai-business.md) | 3 |
| Pharmacy | Help & learning | [pharmacy/learning-help.md](pharmacy/learning-help.md) | 2 |
| Pharmacy | Medicines catalog | [pharmacy/medicines-catalog.md](pharmacy/medicines-catalog.md) | 1 |
| Pharmacy | Units & packaging | [pharmacy/packaging-units.md](pharmacy/packaging-units.md) | 1 |
| Pharmacy | Price update | [pharmacy/price-update.md](pharmacy/price-update.md) | 1 |
| Pharmacy | Stock control | [pharmacy/stock.md](pharmacy/stock.md) | 1 |
| Pharmacy | Stock count (গণনা) | [pharmacy/stock-count.md](pharmacy/stock-count.md) | 1 |
| Pharmacy | Stock movements & adjust | [pharmacy/stock-movements-adjust.md](pharmacy/stock-movements-adjust.md) | 1 |
| Pharmacy | Transfers (Enterprise) | [pharmacy/transfers.md](pharmacy/transfers.md) | 2 |
| Pharmacy | Expiry claims | [pharmacy/expiry-claims.md](pharmacy/expiry-claims.md) | 2 |
| Pharmacy | New purchase | [pharmacy/purchase.md](pharmacy/purchase.md) | 1 |
| Pharmacy | Purchase orders & GRN (মাল বুঝে নিন) | [pharmacy/purchase-orders-grn.md](pharmacy/purchase-orders-grn.md) | 1 |
| Pharmacy | Purchase returns | [pharmacy/purchase-returns.md](pharmacy/purchase-returns.md) | 1 |
| Pharmacy | Suppliers | [pharmacy/suppliers.md](pharmacy/suppliers.md) | 1 |
| Pharmacy | Requests & lost demand | [pharmacy/requests-lost-demand.md](pharmacy/requests-lost-demand.md) | 1 |
| Pharmacy | Stock network (P2P) | [pharmacy/stock-network.md](pharmacy/stock-network.md) | 2 |
| Pharmacy | Doctor network | [pharmacy/doctor-network.md](pharmacy/doctor-network.md) | 3 |
| Pharmacy | Online orders | [pharmacy/online-orders.md](pharmacy/online-orders.md) | 2 |
| Pharmacy | Rx inbox & AI scan | [pharmacy/rx-inbox-scan.md](pharmacy/rx-inbox-scan.md) | 2 |
| Pharmacy | Care Desk | [pharmacy/care-desk.md](pharmacy/care-desk.md) | 3 |
| Pharmacy | Monthly packets (মাসিক প্যাকেট) | [pharmacy/monthly-packets.md](pharmacy/monthly-packets.md) | 2 |
| Pharmacy | Doctor chamber desk (চেম্বার) | [pharmacy/chamber.md](pharmacy/chamber.md) | 3 |
| Pharmacy | Doctor booking at the counter | [pharmacy/doctor-booking.md](pharmacy/doctor-booking.md) | 3 |
| Pharmacy | Lab booking & extra income | [pharmacy/lab-booking-extra-income.md](pharmacy/lab-booking-extra-income.md) | 1 |
| Pharmacy | Health check (BP/sugar) | [pharmacy/health-check.md](pharmacy/health-check.md) | 1 |
| Pharmacy | Automation (AutoRunner jobs) | [pharmacy/automation.md](pharmacy/automation.md) | 1–2 |
| Cross | One side or both (pairs rule) | [cross/one-side-or-both.md](cross/one-side-or-both.md) | 1 |
| Cross | Trade chat (pharmacy ↔ supplier) | [cross/trade-chat.md](cross/trade-chat.md) | 2 |
| Cross | Ordering the easy way — buy list → order card → bargain → agreed = PO (pharmacy ↔ supplier) | [cross/order-deal.md](cross/order-deal.md) | 1 |
| Cross | Messaging — one inbox for every portal, who may message whom (decided, not built) | [cross/messaging-inbox.md](cross/messaging-inbox.md) | 2 |
| Doctor | All doctor / provider modules | [doctor/](doctor/) | 3 |
| Patient | All patient modules | [patient/](patient/) | 3 (find medicine + order: 2) |
| Community | Feed, Q&A, find, groups, circles, safety | [community/](community/) | 3 |
| Supplier | Supplier portal (index) | [supplier/README.md](supplier/README.md) | 2 |
| Partner | Partner portal (index) | [partner/README.md](partner/README.md) | 2 |
| Admin | Admin portal (index) | [admin/README.md](admin/README.md) | 1–3 per module |
| Public | Doctor public profile (`/d/:id`) | [public/doctor-profile.md](public/doctor-profile.md) | 3 |
| Public | Landing, role pages, login/onboarding, demo tour | [public/](public/landing.md) | 1 (tour: prototype only) |
| Backend | DB map · API index · jobs · events | [backend/db-map.md](backend/db-map.md) · [backend/api-index.md](backend/api-index.md) · [backend/jobs-scheduler.md](backend/jobs-scheduler.md) · [backend/events.md](backend/events.md) | — |

## 6. Phase plan
**Phase 1 — pharmacy runs its day (MVP).**
Auth (phone + OTP), tenant + outlet model, roles/permissions, setup wizard; medicine catalog from the Global Master, packaging chain, price update; POS (FEFO, units, discounts with caps, Rx-only/controlled reference, held bills, receipts), returns/void, customers + বাকি + due SMS; purchase entry, purchase orders + goods receive, purchase returns, suppliers + payments; stock control, movements, adjustments with reason, stock count, quarantine; register open/close + দিনশেষ; finance basics (accounts, expenses, cash flow, dues), P&L (WAC), basic reports, DGDA registers; settings; notifications + SMS credit; audit log. Admin: organizations, verification, medicine master, locations, plans & invoices, SMS credit, support tickets, system (admin users, audit, jobs).
Exit criteria: a single-outlet pharmacy sells and buys for 30 days with correct stock, WAC profit and cash.

**Phase 2 — network & Pro.**
Supplier portal (demand feed, offers, orders/dispatch, returns/credit notes, collections, statements, deals, MRP feed, team visits), supplier requests from the pharmacy, network growth (unclaimed records, claims, invitations, referrals); stock network P2P + liquidation; online orders + patient "find medicine" lite; Rx inbox (Rx code / QR / OTP) + AI Rx scan add-on; quotations; multi-outlet transfers (Enterprise); attendance/shifts/salary, loyalty; offline POS; partner portal (leads → trial → paid, commissions, payouts); billing automation (subscription invoices, coupons, credits).

**Phase 3 — care platform.**
Doctor portal (queue, Rx builder, consults, partners & বাকি, earnings, payouts), patient portal (doses, records, AI check, booking, refunds/credits, refill subscriptions, lab), AI care engine across portals + Care Desk, Care Case end to end, platform booking fees (`adm_fees`), marketplace (disputes, refunds, settlements), Health Community + moderation + pulse, AI management (safety rules, triage protocol versions, providers, usage), AI business assistant + planner.

## 7. Conventions for the real build
- API: `/api/v1/...`, Laravel Sanctum (SPA cookie for web, token for Android wrapper). Every response through the `ApiResponse` standard; lists paginated; Bangla text from `lang/bn` (keys = `src/lib/glossary.js`).
- Thin controllers → Services (`App\Services\<Domain>\...`) → Eloquent; validation in FormRequests; output via API Resources; authorization via Policies + `EnsureTenant` / `EnsureOutlet` / `EnsurePlan` / `EnsureAddon` middleware.
- Money in paisa (integer) or `decimal(12,2)`; quantities in **base units** (integer) with the pack chain stored per medicine.
- IDs: ULIDs internally, human numbers per tenant (`INV-1043`, `PO-77`, `C1-OFF-0001`) via a per-tenant sequence table.
- Every prototype store/slice action maps to one endpoint in `backend/api-index.md`.
