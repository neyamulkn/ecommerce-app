# Pharmacy portal — module docs

One file per pharmacy module (menu item or menu group). Each file follows the template in `../README.md`.
Prototype source: `src/portals/pharmacy/*` (screens), `src/mock/slices/*` (seed = data shape, actions = future API), `src/mock/store.jsx` (core actions).

## Modules

| Module | Doc | Purpose (one line) | Menu / route | MVP phase |
|---|---|---|---|---|
| Dashboard — ড্যাশবোর্ড | [dashboard.md](dashboard.md) | Role-aware "today" view: KPIs, আজকের কাজ checklist, alerts, outlet compare, owner summary SMS | `/pharmacy` | 1 |
| POS / New Sale — নতুন বিক্রি | [pos.md](pos.md) | Fast counter sale: search/barcode/Rx → cart (unit, FEFO, discount caps) → payment → receipt; hold, offline, out-of-stock | `/pharmacy/pos` | 1 (Rx scan, Rx code, offline, nearby = 2) |
| Held Sales — হোল্ড করা বিক্রি | [held-sales.md](held-sales.md) | Parked carts with token (#102) → resume in POS | `/pharmacy/held` | 1 |
| Sales History — বিক্রির ইতিহাস | [sales-history.md](sales-history.md) | Invoice list, detail, reprint, Void (permission + PIN + audit), offline sync status | `/pharmacy/sales` | 1 |
| Returns & Exchanges — ফেরত ও বদল | [returns-exchange.md](returns-exchange.md) | Return from original invoice; good → stock, damaged/expired → বিক্রি বন্ধ; cash / due / exchange | `/pharmacy/returns` | 1 |
| Register / Day Close — রেজিস্টার / দিনশেষ | [day-close-register.md](day-close-register.md) | Open drawer, cash in/out, payment-wise reconciliation, close + owner SMS | `/pharmacy/day-close` | 1 |
| Shift handover — শিফট বদল | [shift-handover.md](shift-handover.md) | Blind count, open-work list, incoming recount, per-shift gap + owner SMS, drawer holder in POS | `/pharmacy/handover` | 1 |
| Customers, Dues & Loyalty — কাস্টমার, বাকি ও পয়েন্ট | [customers-dues-loyalty.md](customers-dues-loyalty.md) | বাকির খাতা, credit terms, due SMS, refill reminders, points, groups, occasions | `/pharmacy/customers` | 1 (loyalty/groups = 2) |
| Finance — হিসাব | [finance.md](finance.md) | Accounts & payments, expenses (+approval, recurring), transfers, owner capital/drawing, cash flow, dues aging, সেবা ফি income | `/pharmacy/finance?tab=…` | 1 basics (recurring, cash flow, approvals = 2) |
| Profit & Loss — লাভ-লোকসান | [profit-loss.md](profit-loss.md) | Period P&L (net sales − COGS(WAC) − losses − expenses − MFS charges), "why it changed" | `/pharmacy/profit-loss` | 2 |
| Sales book — বিক্রির হিসাব | [sales-book.md](sales-book.md) | Sales by medicine / company / supplier / generic / staff / customer, any dates, compare, insights, company targets, share to company; night summary + target reminders in the bell | `/pharmacy/sales-book` | 1 |
| Reports & Analytics — রিপোর্ট ও বিশ্লেষণ | [analytics.md](analytics.md) (file name `reports.md` was refused by the docs tooling) | Profit, purchase, stock, lost demand, VAT, profitability (sales + staff moved to বিক্রির হিসাব), forecast; CSV export | `/pharmacy/reports` | 1 (sales/stock basic), 2 (rest) |
| DGDA Registers — সরকারি রেজিস্টার | [registers.md](registers.md) | Dispensing register, controlled-drug ledger, expiry/destruction register; print & CSV | `/pharmacy/registers` | 1 (dispensing + controlled), 2 (expiry/destruction view) |
| Staff, Roles & Outlets — স্টাফ, রোল ও আউটলেট | [staff-roles-permissions.md](staff-roles-permissions.md) | Invite staff, role presets, permission grid, outlet assignment, POS mode, performance, audit log | `/pharmacy/staff` | 1 |
| Attendance, Shifts & Salary — হাজিরা, শিফট ও বেতন | [attendance-salary.md](attendance-salary.md) | Clock in/out, roster, swaps, monthly sheet, salary/advance/payslip → expense | `/pharmacy/attendance` | 3 |
| Settings — সেটিং | [settings.md](settings.md) | Profile/licence, POS rules, invoice, VAT, inventory, payment methods, notifications, care fee, plan & add-ons, backup, offline | `/pharmacy/settings` | 1 |
| Business Assistant (AI) & Planner — ব্যবসার AI সহকারী ও পরিকল্পনা | [assistant-ai-business.md](assistant-ai-business.md) | Owner asks questions; numbers come from computed metrics, AI only explains. Break-even + startup planner | `/pharmacy/assistant`, `/pharmacy/planner` | 3 |
| Help & Learning — সাহায্য ও শেখা | [learning-help.md](learning-help.md) | Free how-to guide + paid courses (lessons + quiz), progress, tours | `/pharmacy/learning` | 2 (help), 3 (courses) |
| Medicines catalog — আমার ক্যাটালগ | [medicines-catalog.md](medicines-catalog.md) | Tenant catalog from Global Master, add medicine, generics/companies/racks, labels, import & opening stock | `/pharmacy/medicines` (+ "ওষুধ যোগ" drawer `?add=1`), `/catalog`, `/labels`, `/import` | 1 *(D2)* |
| Units & Packaging — ইউনিট ও প্যাকেজিং | [packaging-units.md](packaging-units.md) | Pack chain (Box → Strip → Tablet), versions, custom units, preferred POS unit | `/pharmacy/packaging` | 1 *(D2)* |
| Price Update — দাম আপডেট | [price-update.md](price-update.md) | Bulk MRP change by company, scope, history | `/pharmacy/price-update` | 2 *(D2)* |
| Stock Control Center — স্টক | [stock.md](stock.md) | Stock by medicine/batch, low/out/expiring, sell-first, quarantine (বিক্রি বন্ধ) | `/pharmacy/stock` | 1 *(D2)* |
| Stock Count — স্টক গণনা | [stock-count.md](stock-count.md) | Rack-wise count → গরমিল → adjustments | `/pharmacy/stock-count` | 2 *(D2)* |
| Stock movements & adjustments — স্টকের হিসাব / স্টক ঠিক করুন | [stock-movements-adjust.md](stock-movements-adjust.md) | Movement ledger, manual adjustments with reason | `/pharmacy/movements`, `/pharmacy/adjustments` | 1 *(D2)* |
| Transfers — ট্রান্সফার | [transfers.md](transfers.md) | Outlet/warehouse transfers (Enterprise) | `/pharmacy/transfers` | 3 *(D2)* |
| Expiry Claims — মেয়াদ ক্লেইম | [expiry-claims.md](expiry-claims.md) | Expiry/breakage claims and return challans to suppliers | `/pharmacy/expiry-claims` | 2 *(D2)* |
| Purchase — নতুন পারচেজ / পারচেজের ইতিহাস | [purchase.md](purchase.md) | Purchase entry (batch, expiry, free qty, schemes) → stock + WAC + supplier due; history | `/pharmacy/purchase`, `/pharmacy/purchase-history` | 1 *(D2)* |
| Orders & Goods Receive — অর্ডার ও মাল বুঝে নেওয়া | [purchase-orders-grn.md](purchase-orders-grn.md) | PO to supplier, offers, dispatch, GRN | `/pharmacy/purchase-orders` | 2 *(D2)* |
| Purchase Returns — পারচেজ ফেরত | [purchase-returns.md](purchase-returns.md) | Return to supplier from a batch | `/pharmacy/purchase-returns` | 2 *(D2)* |
| Suppliers — সাপ্লায়ার | [suppliers.md](suppliers.md) | Local + platform suppliers, terms, statements, payments | `/pharmacy/suppliers` | 1 *(D2)* |
| Medicine Requests & lost demand — মেডিসিন রিকোয়েস্ট | [requests-lost-demand.md](requests-lost-demand.md) | Out-of-stock / unknown requests, need type, sourcing, lost demand | `/pharmacy/requests` | 2 *(D2)* |
| Stock Network — স্টক নেটওয়ার্ক | [stock-network.md](stock-network.md) | Nearby pharmacies' stock (sharing levels), liquidation of dead stock | `/pharmacy/stock-network` | 3 *(D2)* |
| Doctor Network — ডাক্তার নেটওয়ার্ক | [doctor-network.md](doctor-network.md) | Connected doctors, credit accounts, statements | `/pharmacy/doctors` | 3 *(D2)* |
| Online Orders — অনলাইন অর্ডার | [online-orders.md](online-orders.md) | Patient app orders → অর্ডার নিন → POS/delivery | `/pharmacy/online-orders` | 2 *(D2)* |
| Rx Inbox & Rx Scan — Rx ইনবক্স ও প্রেসক্রিপশন স্ক্যান | [rx-inbox-scan.md](rx-inbox-scan.md) | Digital Rx access, AI scan (add-on) → POS | `/pharmacy/prescriptions`, `/pharmacy/rx-scan` | 2 *(D2)* |
| Care Desk — কেয়ার ডেস্ক | [care-desk.md](care-desk.md) | Counter triage (AI Care add-on), online doctor booking, Rx back to POS, follow-up, referrals; রোগী সেবা menu layout | `/pharmacy/care-desk` | 3 *(D2)* |
| Chamber today — আজকের চেম্বার | [chamber.md](chamber.md) | Doctor in/late/off SMS, live serial + ETA SMS + public page, phone serial, fee to doctor book, deal + day-end settlement, off-app doctor | `/pharmacy/chamber`, `/q/:chamberId` | 3 |
| Doctor Booking — ডাক্তার বুকিং | [doctor-booking.md](doctor-booking.md) | Book a doctor without AI (every plan), one booking list, Rx back to POS; রোগী সেবা রিপোর্ট | `/pharmacy/doctor-booking`, `/pharmacy/care-report` | 3 |
| Lab tests — ল্যাব টেস্ট বুকিং + ওষুধের বাইরে আয় | [lab-booking-extra-income.md](lab-booking-extra-income.md) | Counter lab booking (doctor's tests pre-ticked, patient pays the lab, lab pays a fixed booking fee) + Dashboard card summing the pharmacy's own non-medicine income | `/pharmacy/lab`, `/pharmacy` | 1 |
| Automation & AI — অটোমেশন | [automation.md](automation.md) | আজকের অর্ডার (auto reorder), নজরে রাখুন (leak watch), খাতার ছবি থেকে বাকি, তাকে আছে? (soft start), মুখে বলে বিক্রি, বাকির SMS নিজে থেকে | Home, Customers, POS, Assistant | 1–2 |
| Health Check — স্বাস্থ্য মাপা | [health-check.md](health-check.md) | BP / sugar / temp / SpO2 / pulse / weight at the counter → colour + one line, shared record, SMS, red → Care Desk | `/pharmacy/vitals` | 1 |

*(D2)* = written by Agent D2; phase shown is D1's suggestion — the D2 file is authoritative.

Not separate files (covered elsewhere):
- **Quotations / Draft orders — কোটেশন** (`/pharmacy/quotations`, Pro) → section "Quotations" in [pos.md](pos.md) (the quote converts to a POS cart). Needs its own file if the module grows.
- **Health Community** (`/community?as=ph`) → `docs/community/`.
- Global search + notification bell (`pharmacyShell` in `menu.js`) → [dashboard.md](dashboard.md) §7.

## Conventions used in these docs

- **Tenant scope:** every pharmacy table has `pharmacy_id` (tenant) and, where data belongs to a branch, `outlet_id`. A global scope `BelongsToPharmacy` filters by the logged-in tenant; outlet filter comes from the user's data scope (`all` / `assigned` / `own_outlet` / `own_shift`, see staff-roles-permissions.md).
- **Quantities** are integers in **base units** (tablet, capsule, bottle, sachet). `unit` + `qty` are kept on lines only for display/receipt/register.
- **Money** is `decimal(12,2)` in BDT; rates per base unit `decimal(12,4)`. Server rounds; client numbers are previews only.
- **IDs:** bigint PK + a human number per tenant (`INV-1046`, `RT-202`, `CL-901` …) generated by a per-tenant sequence table (`document_sequences`), never by the client — except offline invoice numbers (`C1-OFF-0001`) which are reserved per device.
- **API base:** `/api/v1/pharmacy/...`, JSON, `ApiResponse` envelope, FormRequest validation, API Resources, policies named `<Model>Policy`, permission keys from `stk_perms` (see staff-roles-permissions.md).
- **Audit:** one `audit_logs` table (tenant, user, outlet, action, subject_type/id, detail, before/after json, ip, device, at). Prototype: `stk_audit` (+ `sales_audit`, `stk_log`).
- **Queues:** `sms` (SMS/WhatsApp), `notifications` (push/in-app), `reports` (aggregation), `ai` (LLM calls), `default`.
- **Words:** UI text follows `GLOSSARY.md` / `src/lib/glossary.js` (e.g. স্টক, বাকি, ফেরত, দিনশেষ, বিক্রি বন্ধ, টাকা দিন).
- [প্রথম দিন — নতুন দোকান চালু](first-day-setup.md) — setup, Excel থেকে শুরুর স্টক, প্রথম বিক্রি, দিনশেষ
- [সাপ্লায়ার খুঁজুন (বাজার)](find-suppliers.md) — ওষুধ বা সাপ্লায়ার দিয়ে খোঁজা, দর, ছাড়, ফিল্টার, তুলনা, মেসেজ, দাম চাওয়া

- [quick-actions.md](quick-actions.md) — ⚡ দ্রুত কাজ: বাকি আদায়, খরচ, নেই — লিখে রাখি (২–৪ চাপ), ঐচ্ছিক লিখে / বলে (২০২৬-১১-১৬)
