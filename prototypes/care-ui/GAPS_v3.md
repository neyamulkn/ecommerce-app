# Gap list v3 — chat 16 (profit analysis, 13-menu structure, portals, Health Community) + extra real-life needs

Read `AGENT_BRIEF.md` and `GAPS.md` first (contracts still apply). Chat 16 full text:
`C:\Users\neyam\Downloads\fermecy_chat16_profit_portals_community.txt` — read the section(s) for your part.

## Foundation already done
- Pharmacy menu restructured to chat 16's 13 menus + "Prescriptions & AI Care" + "Network & Orders" + "Health Community" link
  (`src/portals/pharmacy/menu.js`). New routes + stub pages: `/pharmacy/profit-loss` (ProfitLoss.jsx), `/pharmacy/assistant`
  (Assistant.jsx), `/pharmacy/planner` (Planner.jsx), `/pharmacy/attendance` (Attendance.jsx); Finance menu links to
  `/pharmacy/finance?tab=expenses|cashflow|dues`.
- New add-on key `ai_business` (on in demo). New empty slices: `finance.js` (prefix `fin_`), `workforce.js` (prefix `wf_`),
  `community.js` (prefix `com_`). New portal stub `src/portals/community/routes.jsx` exporting `communityRoutes` (wired in main.jsx).
- Profit uses WAC `med.cost` (lib/stock.js). Sales rows carry `cashier, role, outletId, lines[{medicineId, baseQty}]`.
- Existing finance-ish state you must reuse, not duplicate: `expenses` (core), `stk_accounts`, `stk_payments`, `stk_doctorCredit`
  (pharmacyStock), `sales_returns`, `sales_quarantine`, `sales_overrides` (pharmacySales), `stk_claims`, `stk_adjustments`,
  `register`, `sales_closings`. Read them defensively (`x || []`).

## Rules from chat 16 that must hold
- Profit ≠ Cash ≠ Inventory value. Buying stock is an asset, not an expense; supplier payment settles a liability; owner
  withdrawal (Drawings) and owner capital are NOT expenses/income.
- Dashboard = what is happening; Finance = money entries; Reports = analysis; AI explains numbers computed by code, never invents.
- AI Healthcare ≠ AI Business Assistant. Doctor referral never earns commission.

## F — Finance, P&L, BI, AI business, planner
Files: `ProfitLoss.jsx`, `Assistant.jsx`, `Planner.jsx`, `Finance.jsx`, `Reports.jsx`, `Dashboard.jsx` (add widgets only, keep
existing role views), `src/mock/slices/finance.js`; may create `F_*.jsx` in `src/portals/pharmacy/`.
1. **Profit & Loss** page: presets Today / Yesterday / This week / Last week / This month / Last month / This year / Custom; compare
   with previous period (Δ and %); statement: Gross sales − Sales returns − Discounts = Net sales; − COGS (WAC) = Gross profit
   (margin %); − Inventory losses (expiry/damage/adjustment/quarantine destroy); − Operating expenses by category; − Payment charges
   (bKash/Nagad/card % configurable) = Net operating profit; Drawings shown separately (not deducted). Breakdowns: by outlet,
   category, payment method, cashier; export CSV/PDF(print); plain-Bangla explanation lines ("কেন লাভ কম").
2. **Finance**: tabs Accounts & transactions (Cash / Bank / bKash / Nagad balances; **account transfer**; owner **capital in** and
   **drawings**; every row typed), **Expenses** (categories list from chat 16, receipt photo (demo), approval status for staff-entered,
   added by, **recurring expenses** (rent/salary/internet monthly — auto-create on due date or "confirm" queue)), **Cash Flow**
   statement (opening, cash sales, due collected, supplier payments, expenses, drawings, transfers, closing — by account, by period),
   **Dues** (customer receivable aging 0–30/31–60/60+; supplier payable by invoice with due dates and a due calendar; pay/collect).
3. **Reports**: Medicine profitability table (qty, sales, COGS, GP, margin %, returns, current stock, last purchase price, 7-period
   sparkline), Category profitability, Supplier comparison (last rate per medicine across suppliers, cheapest highlight), Purchase vs
   sales, days-of-stock-left + simple demand forecast (moving average) feeding reorder.
4. **AI Business Assistant** page (+ Dashboard insight card): chat UI; suggested questions (এই মাসে আসল লাভ কত? কোন ওষুধে বেশি লাভ?
   কোন খাতে বেশি খরচ? কত টাকার স্টক আটকে আছে? কী অর্ডার করা উচিত? গত মাসের তুলনায় কেমন?) answered by deterministic code over
   store data with a "হিসাব থেকে" source line; proactive alerts (sales falling N days, expense category up X%, cash shortage,
   overstock, near-expiry value, dues overdue). Never fabricate numbers.
5. **Business Planner**: Startup calculator (investment, rent, salary, other, margin → monthly expense, daily/monthly break-even,
   payback months, ROI) and, for existing pharmacy, live break-even vs actual this month.

## S — Staff roles, attendance, shifts, salary, loyalty, help
Files: `Attendance.jsx`, `Staff.jsx`, `Customers.jsx` (add loyalty only), `Learning.jsx` (add Help/User guide only),
`src/mock/slices/workforce.js`, `src/mock/slices/session.js` (add roles/demo users), `src/portals/pharmacy/menu.js` (only role
arrays), `src/mock/slices/pharmacyStock.js` (only `stk_perms`/`PERMS`/`ROLES` additions; add `credit_limit` permission).
1. New roles from chat 16: co_owner, general_manager, branch_manager, accountant, inventory_manager, purchase_manager, sales_staff
   (+ existing owner, manager, pharmacist, cashier, store). Permission = Role + Outlet + Action + Data scope (own outlet / assigned
   outlets / all; own shift only for cashier). Add demo users (e.g. Accountant) to DEMO_USERS; menus gate correctly (accountant →
   Finance + Reports; purchase manager → Purchases/Suppliers; inventory manager → Inventory).
2. Attendance & Shifts: clock in/out (demo PIN or selfie placeholder), late/absent, shift roster per outlet (morning/evening),
   swap request, monthly attendance sheet.
3. Salary: monthly salary per staff, advance, deductions (absent), payslip, "Pay" → creates expense (category Salary) via the finance
   expense path (update core `expenses` with setState) and account debit.
4. Staff activity & performance (sales, discounts, voids, returns, attendance) using real sales rows (`cashier`).
5. Customer loyalty: points earned per ৳100 (derived from sales), redeem as discount (store redemptions in your slice; POS reads
   nothing — show "points available" on customer sheet and a redeem → discount code), birthday/occasion SMS list, customer groups.
6. Learning Center: add "Software user guide / Help" section (short how-to cards per daily task) — keep courses.

## C2 — Health Community (new 7th layer)
Files: everything in `src/portals/community/`, `src/mock/slices/community.js`; may add a Community tab/tile in
`src/portals/patient/PatientLayout.jsx` / `Home.jsx`, a menu entry in `src/portals/doctor/routes.jsx` and `src/portals/supplier/routes.jsx`
and `src/portals/partner/routes.jsx`, and a moderation page + route in `src/portals/admin/` (routes.jsx).
Mobile-first standalone app shell at `/community` (top bar, bottom tabs: Feed · Q&A · Find · Groups · Me), usable by any logged-in
role (show who you are: patient / verified doctor / verified pharmacy).
1. Feed with post composer and post types: Question, Doctor recommendation, Pharmacy recommendation, Medicine availability, Medicine
   discussion, Disease experience, Hospital/clinic review, Health awareness, Doctor answer. Actions **Helpful / Recommend /
   Discussion (reply) / Save** (no plain Like); report.
2. Q&A: Accepted answer, Helpful answers, **Verified Doctor answer** badge with "সাধারণ তথ্য, প্রেসক্রিপশন নয়" + "এই ডাক্তার দেখান"
   (→ `/patient/doctors`); **Ask anonymously** for sensitive topics.
3. **Medicine availability post = live answer** from pharmacy stock (shared `networkPharmacies` + Shifa `stockOf`, respecting each
   pharmacy's `sharing`) with Reserve link — no pharmacy comments needed.
4. Find: Doctors directory (from shared `doctors`, not duplicated) with **Verified Visit** recommendations (only patients with an
   appointment/Rx from that doctor), recommendation count by area; Pharmacies (verified, delivery, area); Hospitals & clinics reviews.
5. Groups: condition circles (Diabetes, Heart, Child, Women, Mental wellness, Senior, Nutrition) and local communities (Mirpur,
   Pallabi, Rangpur…), join/leave, group feed.
6. **Blood & Emergency help** (blood group, hospital, area, need by → matched donors list, "I can donate"), **Local Health Alerts**
   (moderator-approved, e.g. dengue cases rising in Mirpur), **Events & health camps**, **Medically reviewed** articles.
7. Trust: verified badges, contribution points + badges (Community Educator for doctors), trust score, strike system; report →
   admin moderation queue (approve/remove/warn, misinformation correction note); AI spam/misinformation flag (rule-based demo).
8. Facebook share/sync toggle on a post (demo) — community stays source of truth.
Seed rich Bangla demo content (15–25 posts, answers, groups, events, 2 blood requests, 1 health alert).
