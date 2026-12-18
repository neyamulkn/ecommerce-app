# Finance — হিসাব (Accounts, Expenses, Cash Flow, Dues)
**Portal:** Pharmacy · **Menu:** হিসাব → অ্যাকাউন্ট ও লেনদেন · খরচ · ক্যাশ ফ্লো · বাকি হিসাব · দিনশেষ · **Routes:** `/pharmacy/finance?tab=accounts|expenses|cashflow|dues` · **Who:** MONEY = owner, co_owner, general_manager, branch_manager, manager, accountant · **Plan/add-on:** all plans (Advanced Accounting add-on `accounting` = chart of accounts / balance sheet, not in prototype) · **MVP phase:** 1 (money accounts, payments in/out, expenses, receivable/payable lists, supplier & customer payments) · 2 (expense approval, recurring expenses, transfers, owner capital/drawing, cash-flow statement, MFS charges, সেবা ফি income card)

## 1. What it does
Keeps the shop's money straight without accounting jargon. Four money accounts (ক্যাশ, ব্যাংক, বিকাশ, নগদ) with balances; every money row is typed (বিক্রি, বাকি আদায়, সাপ্লায়ার পেমেন্ট, খরচ, ট্রান্সফার, মালিকের মূলধন/উত্তোলন, চার্জ, টাকা ফেরত). Staff record expenses by category with receipt photo; big staff expenses wait for owner approval; rent/bills can be recurring (auto or confirm). Cash Flow shows opening → in/out by type → closing per account. Dues shows receivables (customers, aging) and payables (suppliers by invoice with due dates). Core rule shown everywhere: **লাভ ≠ ক্যাশ** — buying stock is not an expense, paying a supplier settles a due, owner drawing/capital is not profit/expense.

### 2026-11-14 — one path for each kind of money
- **Expenses:** Day close "খরচ যোগ করুন" now uses `fin_addExpense` (category guessed from the words, account cash = drawer) — same row, payment and account move as Finance → খরচ. `addExpense` in store.jsx is legacy (unused).
- **Customer money:** `receiveCustomerPayment(customerId, amount, method, note, asAdvance)` is the only path — counter, Customers page (method chips ক্যাশ/বিকাশ/নগদ/রকেট/ব্যাংক) and Finance → টাকা পেলাম. It pays the due first (extra = advance), logs `dueCollections` (day close) and writes `stk_payments` + moves the account (Finance balances, cash flow).
- **Accounts:** Rocket has its own account (`rocket`); method → account: Card→bank, Cheque→bank, COD→cash (`METHOD_ACCOUNT`). Counter sales stay computed per method in `F_engine.allFlows` (not double-posted).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab অ্যাকাউন্ট ও লেনদেন | Balance per account, recent typed rows (1/7/30 days), সেবা ফি income card (`fin-care-fee`) | ট্রান্সফার · মালিকের টাকা যোগ · মালিকের উত্তোলন |
| TransferSheet | From → to account, amount, note (from ≠ to) | ট্রান্সফার |
| OwnerSheet | Capital (in) or drawing (out): account, amount, note | Save |
| Tab খরচ | By category, pending approvals (badge count), recurring templates & due-this-month queue | খরচ যোগ · অনুমোদন / বাতিল · কনফার্ম / এ মাসে বাদ |
| ExpenseSheet | Category (`EXPENSE_CATEGORIES`), amount, account, note, receipt photo, "নিয়মিত করুন" | Save |
| RecurringSheet | Head, category, amount, account, outlet, day of month, mode (আমাকে জিজ্ঞেস করবে / নিজে থেকে যোগ হবে) | Save / pause |
| Tab ক্যাশ ফ্লো | Account chips (সব/ক্যাশ/ব্যাংক/বিকাশ/নগদ), period, opening, in by type, out by type, closing, rows | Export CSV |
| Tab বাকি হিসাব | পাবো (customers: aging 0–30/31–60/60+) / দেবো (suppliers: invoice, due date, in N days, calendar) | টাকা নিন (ReceiveSheet) · টাকা দিন (PaySheet) |
| ReceiveSheet / PaySheet | Party, amount, method (`MethodPick`), note | Save |
| Settings in P&L page: MFS charge % (`fin_setCharge`), expense approval limit (`fin_setApprovalLimit`) | | |

## 3. User flows
1. **Expense by staff:** cashier adds "বিদ্যুৎ বিল ৳1,350" from ক্যাশ → amount > approval limit (৳500) and role not owner-ish → status `pending`; money already left the account (debited). Owner sees pending badge → অনুমোদন (→ counts in P&L) or বাতিল (money credited back, row "খরচ বাতিল — টাকা ফেরত").
2. **Recurring rent:** owner creates "দোকান ভাড়া — Mirpur 10 ৳18,000, day 1, bank, confirm". On day 1 it appears in "এ মাসে কনফার্ম করুন" → কনফার্ম (optionally edit amount) or এ মাসে বাদ. Mode `auto` templates post themselves on the day (prototype: when Finance opens; real: scheduler).
3. **bKash → bank transfer:** TransferSheet ৳15,000 bkash → bank → both balances move; not income/expense.
4. **Owner drawing:** "বাসার খরচ ৳20,000" from bank → balance down, P&L untouched, shown separately ("মালিক তুলেছেন … লাভের চেয়ে বেশি" warning in P&L).
5. **Pay supplier:** Dues → দেবো → Rahman Medicine ৳15,000 Bank → supplier due down, payment row, bank down.
6. **Collect customer due:** Dues → পাবো → Md. Selim → ReceiveSheet → ledger + account in.

## 4. Business rules
- **One bill, three separate money parts (`src/lib/saleParts.js`, 2026-11-14):** the patient pays once, but the books never mix — (1) **medicine** = the pharmacy's sale (profit, VAT, discount, points); (2) **own service fees** (পরামর্শ সেবা ফি, স্বাস্থ্য মাপা) = pharmacy income in its own category ("ওষুধের বাইরে আয়"), not medicine sales; (3) **doctor visit fee** taken at the counter = the doctor's money held by the shop — never sales, income, discount, VAT or points; it sits in a "ডাক্তারকে দিতে হবে" liability and is paid out per the doctor ↔ pharmacy agreement. Dashboard "আজকের বিক্রি / টাকা পেয়েছি", the POS "আজ" chip, day close "মোট বিক্রি", sales history "মোট বিক্রি" (with a "ডাক্তারের ফি ৳X আলাদা" hint), the Reports staff table and the P&L engine all read `pharmacyTotalOf / pharmacyPaidOf / medicineOf`, never `sale.total`. A bill with only a doctor fee adds nothing to sales or P&L. Cash flow still shows the cash (it really came in) and the payout later. Better path when possible: the patient pays the doctor fee by bKash link straight to the platform, so the shop never holds it.
- **Accounts:** `cash`, `bank`, `bkash`, `nagad` (+ more allowed). Method → account map: Cash→cash, bKash→bkash, Nagad→nagad, Bank/Card→bank (`METHOD_ACCOUNT`); Rocket has no account in the map (falls to cash — bug).
- Balance = opening + Σ in − Σ out of **posted** money rows. Counter sales must be posted (per sale or at register close) — prototype keeps them "unbooked" and adds on the fly (`F_engine.balances`).
- **Expense approval:** status `approved` if the user is owner/co_owner/manager/general_manager/accountant (`isOwnerish`) **or** amount ≤ `approval_limit` (default ৳500); else `pending`. Decision needs `approve_expense`. Pending is excluded from P&L, shown as "অনুমোদনের অপেক্ষায়". Reject = reversing money row (cash returned/recovered).
- Expense categories (stored key → Bangla): Rent দোকান ভাড়া, Salary কর্মচারীর বেতন, Electricity বিদ্যুৎ বিল, Internet ইন্টারনেট বিল, Transport মালামাল পরিবহন, Maintenance দোকান মেরামত, Software সফটওয়্যার খরচ, Bank Charges ব্যাংক চার্জ, Marketing প্রচার খরচ, Other অন্যান্য. Free-text heads mapped by `categoryOf()`. "ওষুধ কেনা খরচ নয় — সেটা পারচেজে দিন" (block category "medicine purchase").
- **Recurring:** one post per template per month (`last_posted = YYYY-MM`); posting date = min(day, today); `auto` posts on the day, `confirm` waits in the queue; skip marks the month done; pause via `active`.
- **Transfer:** from ≠ to; amount ≤ from balance (proposed; prototype allows negative).
- **Owner entries:** capital (in) / drawing (out) never income/expense; kept in `finance_transactions`.
- **Salary advance** = money out, not expense (attendance-salary.md); salary payment = expense of earned salary, account debit = net paid.
- **MFS/card charges:** % per method (`bKash 1.5`, `Nagad 1.25`, `Card 1.8`, `Rocket 1.5`) applied to money received by that method → expense line in P&L + outflow in cash flow (computed). Real build: post an actual charge row per settlement (or per sale) so balances match the merchant statement.
- **Receivables:** customers with due > 0, aging by `due_since` (0–30 / 31–60 / 60+).
- **Payables:** supplier due spread FIFO over unpaid purchase invoices (newest invoices remain unpaid, oldest settled first), due date = invoice date + supplier `terms_days` (default 15); leftover = "আগের বাকি" due today.
- **সেবা ফি income** (pharmacy consult service fee) = Σ POS service lines `kind = care_fee` — pharmacy's own income, separate from medicine sales and from the doctor's visit fee (which is collected for the doctor and must be a payable/settlement, not income).
- All Finance screens respect outlet scope; accountant sees assigned outlets.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `money_accounts` | id, pharmacy_id, code (`cash`/`bank`/`bkash`/`nagad`), name ("DBBL Current A/C"), type (`cash`/`bank`/`mfs`), opening_balance, balance (cache), outlet_id (nullable) | `stk_accounts` |
| `money_transactions` | id, pharmacy_id, outlet_id, money_account_id, direction (`in`/`out`), amount, type (`sale`/`collection`/`supplier`/`expense`/`transfer`/`drawing`/`capital`/`charge`/`refund`/`register`/`salary`/`advance`/`other`), party_type (`customer`/`supplier`/`staff`/`expense`/`doctor`/`other`), party_id, method, ref_type/ref_id, transfer_group_id, note, by_user_id, at | `stk_payments` + parts of `fin_transactions`; idx (money_account_id, at), (party_type, party_id) |
| `finance_transactions` | id, type (`transfer`/`drawing`/`capital`), from_account_id, to_account_id, amount, note, by_user_id, at | `fin_transactions` (each creates 1–2 money_transactions) |
| `expenses` | id, pharmacy_id, outlet_id, head, category, amount, money_account_id, note, receipt_file_id, added_by, role, status (`approved`/`pending`/`rejected`), decided_by, decided_at, recurring_expense_id, source (`manual`/`recurring`/`salary`/`register`), staff_id, payslip_id, register_session_id, spent_at | core `expenses`; soft delete |
| `expense_categories` | key, name_bn, name_en, is_system | seed from `EXPENSE_CATEGORIES` |
| `recurring_expenses` | id, pharmacy_id, outlet_id, head, category, amount, money_account_id, day_of_month, mode (`auto`/`confirm`), active, last_posted_month | `fin_recurring` |
| `finance_settings` | pharmacy_id, approval_limit, charges json `{bKash:1.5,…}` | `fin_settings` |
| `files` | receipt photos | see cross/files-uploads |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/finance/accounts` | — | accounts + balances | MONEY |
| GET | `/api/v1/pharmacy/finance/transactions?account=&type=&from=&to=&page=` | — | typed rows | MONEY |
| POST | `/api/v1/pharmacy/finance/transfers` | from, to, amount, note | transfer (`fin_transfer`) | MONEY |
| POST | `/api/v1/pharmacy/finance/owner-entries` | type capital/drawing, account, amount, note | (`fin_ownerEntry`) | OWNERS (proposed) |
| GET | `/api/v1/pharmacy/expenses?status=&category=&from=&to=` | — | list + totals by category | MONEY (staff: own) |
| POST | `/api/v1/pharmacy/expenses` | category, amount, account, note, head, receipt_file_id, outlet_id | expense with status (`fin_addExpense`) | sell/MONEY |
| POST | `/api/v1/pharmacy/expenses/{id}/decision` | decision approved/rejected | expense (`fin_decideExpense`) | `approve_expense` |
| CRUD | `/api/v1/pharmacy/recurring-expenses` (+ `PATCH /{id}/toggle`) | template | (`fin_saveRecurring`, `fin_toggleRecurring`) | MONEY |
| POST | `/api/v1/pharmacy/recurring-expenses/{id}/post` | amount? | expense (`fin_postRecurring`) | MONEY |
| POST | `/api/v1/pharmacy/recurring-expenses/{id}/skip` | — | (`fin_skipRecurring`) | MONEY |
| GET | `/api/v1/pharmacy/finance/cash-flow?account=&from=&to=` | — | opening, byType in/out, closing, rows (`cashFlow`) | MONEY |
| GET | `/api/v1/pharmacy/finance/receivables` | — | aging (`receivables`) | MONEY |
| GET | `/api/v1/pharmacy/finance/payables` | — | by invoice + due date (`payables`) | MONEY |
| POST | `/api/v1/pharmacy/finance/payments` | direction, party_type, party_id, amount, method, ref, note | money row + due update (`stk_recordPayment`, `paySupplier`, `receiveCustomerPayment`) | MONEY |
| PUT | `/api/v1/pharmacy/finance/settings` | approval_limit, charges | (`fin_setApprovalLimit`, `fin_setCharge`) | OWNERS |
| GET | `/api/v1/pharmacy/finance/service-fee-income?from=` | — | total, count, waived (`careFeeIncome`) | MONEY |

## 7. Backend responsibilities (not visible on screen)
- **Posting:** every money-moving action (sale payment, due collection, supplier payment, expense, refund, register cash in/out, salary, advance, transfer, owner entry, MFS charge) creates `money_transactions` inside the same DB transaction as the business record; account `balance` cache updated with row lock on the account.
- Expense status computed server-side (role + limit), never sent by the client.
- Recurring: scheduler daily 06:00 (queue `default`) `PostAutoRecurringExpenses` (mode auto, day ≤ today, not posted this month) + notification for `confirm` templates due today.
- MFS charges: nightly job `PostPaymentCharges` per method per day (or real settlement import later).
- Events: `ExpenseCreated` (pending → notify approvers), `ExpenseDecided`, `SupplierPaid` (supplier statement), `TransferMade`.
- Audit: Expense approved/rejected, Expense deleted/edited, Transfer, Owner capital/drawing, Approval limit changed, Charge % changed, Opening balance changed.
- Caching: dashboard balances cached 60 s; cash flow for long ranges uses daily account snapshots (`money_account_daily_balances`, built by `reports` queue).

## 8. Integrations with other modules
- **POS / Day close / Returns** (counter money), **Customers** (receivables), **Suppliers / Purchase** (payables, `savePurchase` paid part), **Attendance-salary** (salary expense, advances), **P&L** (approved expenses, charges, drawings), **Reports**, **Care Desk** (service fee income), **Doctor Network** (doctor credit statements `stk_doctorCredit` — separate ledger, never mixed with medicine sales), **Assistant** ("হাতে কত টাকা আছে?").

## 9. Edge cases
- Rejecting an expense that was paid in cash yesterday → money "returns" to the account today (prototype); real: reversing row dated today with link.
- Recurring template day 31 in a 30-day month → posts on the last day.
- Transfer to the same account → 422 "একই অ্যাকাউন্টে ট্রান্সফার হয় না".
- Supplier overpaid → due clamps at 0 (prototype); real: supplier advance.
- Expense entered offline at the counter → queued.
- Deleting an account with balance → blocked.

## 10. Open questions
- Should a pending (not yet approved) expense already debit the account? (prototype: yes).
- Who can do owner entries (capital/drawing) — owners only?
- Transfers below zero balance allowed?
- MFS charge percentages are illustrative; real per-merchant rates and whether the shop absorbs them.
- Advanced Accounting add-on (chart of accounts, balance sheet) — scope not defined.
- Two expense writers exist: `addExpense` (Day close, simple row, no account/payment row → treated as cash in `allFlows`) and `fin_addExpense` — unify.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Finance.jsx` (`AccountsTab`, `ExpensesTab`, `CashFlowTab`, `DuesTab`, `ReceiveSheet`, `PaySheet`, `ExpenseSheet`, `TransferSheet`, `OwnerSheet`, `RecurringSheet`), `F_engine.js` (`allFlows`, `balances`, `cashFlow`, `receivables`, `payables`, `allExpenses`, `recurringDue`), `F_ui.jsx`, `care/ServiceFee.jsx` (`CareFeeIncomeCard`).
- Actions: `fin_addExpense`, `fin_decideExpense`, `fin_transfer`, `fin_ownerEntry`, `fin_saveRecurring`, `fin_toggleRecurring`, `fin_postRecurring`, `fin_skipRecurring`, `fin_runAutoRecurring`, `fin_setCharge`, `fin_setApprovalLimit` (finance.js); `stk_recordPayment` (pharmacyStock.js); `addExpense`, `paySupplier`, `receiveCustomerPayment` (store.jsx).
- Constants: `EXPENSE_CATEGORIES`, `ACCOUNTS`, `categoryOf`, `METHOD_ACCOUNT`, `PAY_METHODS`.
- data-tour: `fin-care-fee`. Demo: accounts cash ৳22,450 / DBBL ৳272,300 / bKash ৳23,780 / Nagad ৳15,420 (raised 2026-11-21 so month-start balances stay above 0); `FT-11/12/13`; `RC-1…4`; approval limit ৳500.

- **Bulk approve (2026-11-15):** staff expenses waiting — every row starts ticked; untick doubtful ones → **টিক দেওয়াগুলো অনুমোদন (N) · ৳X**. Reject stays one by one (asks). Recurring expenses due this month → **সব কনফার্ম (N) · ৳X**.

## আপডেট ২০২৬-১১-১৫: ছোট পাতা
- হিসাব → অ্যাকাউন্ট: দুই ভাগ "কোথায় কত টাকা" আর "লেনদেন"; অ্যাকাউন্টে চাপ দিলে তার লেনদেন খোলে। টাকা সরান / মালিক টাকা দিলেন / তুললেন এখন ওপরের "কাজ ▾" মেনুতে। দিনশেষ ৪ ট্যাবে (টাকা মেলান · ক্যাশ ঢোকানো ও খরচ · শিফটের সারাংশ · আগের দিন)। লাভ-লোকসান ৩ ভাগে (সারাংশ · বিস্তারিত হিসাব · কোথা থেকে লাভ), এক্সেল / PDF "ডাউনলোড ▾"-তে।

## 12. টাকা কোথায় — পুরো হিসাবের খাতা (২০২৬-১১-২১)
**সিদ্ধান্ত (ChatGPT + Gemini আলাপ, বাস্তব সফটওয়্যার দেখে):** ভেতরে একটাই double-entry খাতা, সব প্ল্যাটফর্মের জন্য (ফার্মেসি এখন; সাপ্লায়ার আর Admin পরে একই ইঞ্জিনে, শুধু আলাদা খাতের টেমপ্লেট)। মালিক কখনো ডেবিট / ক্রেডিট লেখেন না — বিক্রি, কেনা, পেমেন্ট, খরচ সেভ হলেই খাতায় দুই দিকে অটো লেখা হয়। বাইরে সহজ খাতা আর টাইমলাইন।

**মেনু:** হিসাব → **টাকা কোথায়** (এখন প্রথম ট্যাব) → ৩টা ভাগ:
| ভাগ | কী দেখায় | কে |
|---|---|---|
| এখন কোথায় | ব্যবসার মোট মূল্য; "যা আছে" (টাকা প্রতি অ্যাকাউন্টে, ওষুধের স্টক কেনা দামে + MRP-তে কত, কাস্টমারের বাকি, কর্মচারীর অগ্রিম, দোকানের জিনিসপত্র, যাচাই বাকি) আর "যা দেবো" (সাপ্লায়ার, লোন প্রতিটা আলাদা, ডাক্তারের ফি, কাস্টমারের অগ্রিম); "এই মূল্য কীভাবে হলো" — শুরুর অংশ + দিলেন + লাভ − তুললেন = মোট মূল্য, দুই দিক মিলছে কিনা (✓ / গরমিল); মালিক কোন কাজে কত তুলেছেন; **টাকার পথ** — এই মাসে টাকা কোথা থেকে এলো, কোথায় গেলো, শুরুর টাকা → শেষের টাকা | pharmacy-finance |
| টাইমলাইন | প্রতিটা ঘটনা তারিখ ধরে: ধরন, কী, "ক্যাশে এলো ৳X / ব্যাংক থেকে গেলো ৳Y", আর কী বদলালো (স্টক কমলো, বাকি বাড়লো)। সময় / ধরন / অ্যাকাউন্ট দিয়ে ছাঁকা। চাপ দিলে বিস্তারিত: টাকা, আর যা বদলালো, বিলে লাভ কত, মূল পাতার লিংক | pharmacy-finance |
| হিসাবরক্ষকের খাতা | ট্রায়াল ব্যালেন্স (গ্রুপ ধরে, মিলেছে কিনা), যেকোনো অ্যাকাউন্টের খাতা (শুরু, প্রতিটা লাইন, চলমান ব্যালেন্স, শেষ), CSV; টাইমলাইনের বিস্তারিতে ডেবিট / ক্রেডিট টেবিল | `pharmacy-finance-books` (GM, accountant; owner সব) |

**নতুন কাজ (উপরের "কাজ ▾" মেনুতে):** লোন নিলাম / কিস্তি দিলাম (আসল দেনা কমায়, সুদ = খরচ "লোনের সুদ") · দোকানের জিনিস কিনলাম (ফ্রিজ, তাক — খরচ নয়, সম্পদ) · মালিক টাকা তুললেন এখন **কী কাজে** জিজ্ঞেস করে (বাসা বাজার, বাসা ভাড়া, পড়ালেখা, চিকিৎসা, নিজের কেনাকাটা, আত্মীয়কে, অন্যান্য)।

**নিয়ম:**
- একটা ঘটনা = একটা এন্ট্রি, দুই দিকের যোগ সমান; সংরক্ষিত এন্ট্রি বদলায় না, ভুল হলে উল্টো এন্ট্রি।
- টাকা নেওয়া / দেওয়ার পদ্ধতি → অ্যাকাউন্ট: আগের মতোই `accountFor(method)`; বিলে একাধিক পদ্ধতি থাকলে প্রতিটা আলাদা লাইন; বাকি অংশ কাস্টমারের নামে।
- ডাক্তারের ফি কখনো বিক্রি বা আয় নয় — "ডাক্তারকে দেবো"; নিজের সেবা ফি আলাদা আয়।
- অনুমোদনের অপেক্ষার খরচ লাভে আসে না — "যাচাই বাকি"-তে থাকে; অনুমোদন হলে খরচ।
- রেজিস্টারে লেখা ক্যাশ ঢোকা / বের হওয়া যার কারণ জানা নেই — "যাচাই বাকি"।
- খাতা শুরু: `fin_books.start` (না থাকলে গত মাসের ১ তারিখ)। শুরুর দিনের হিসাব আসল বিল্ডে Opening wizard থেকে; প্রোটোটাইপ আজকের সংখ্যা থেকে পিছনে হিসাব করে (শুধু ডেমো)।
- **নমুনা:** BRAC ব্যাংকের লোন ৳১,০০,০০০ ও ১ম কিস্তি, ফ্রিজ ৳৪৮,০০০, মেয়ের স্কুলের বেতন (উত্তোলন), শুরুর দিনের জিনিসপত্র ৳১,৮৫,০০০ (`fin_transactions` FT-14…17, `fin_books`)।

**ফাইল:** `src/lib/ledger/core.js` (সব খাতার এক ইঞ্জিন) · `src/portals/pharmacy/F_ledger.js` (ফার্মেসির খাত + লেখার নিয়ম + পাতার হিসাব) · `src/portals/pharmacy/finance/MoneyBook.jsx` (পাতা + লোন / জিনিস ফর্ম) · ব্যাকএন্ড: [../backend/changes-2026-11-21.md](../backend/changes-2026-11-21.md) §4।

**সাপ্লায়ার আর Admin-এর খাতা (পরে, একই ইঞ্জিন):**
- সাপ্লায়ার / ডিস্ট্রিবিউটর টেমপ্লেট: দোকানের কাছে পাবো (দোকান ধরে), SR / ডেলিভারির লোকের হাতে থাকা আদায়, কোম্পানিকে দেবো, ফেরত মালের Credit Note, trade discount, বোনাস।
- প্ল্যাটফর্ম / Admin টেমপ্লেট: সাবস্ক্রিপশন আয়, পেমেন্ট গেটওয়েতে সেটেলমেন্ট বাকি, প্রতিটা seller / পার্টনারকে দেবো, কমিশন আয়, VAT দেবো।
- ফার্মেসি ↔ সাপ্লায়ার: দুজনের খাতায় একই লেনদেনের নম্বর → মিল না হলে দুজনকেই দেখাবে।

**এখনো বাকি:** লাভ-লোকসান পাতা এই খাতা থেকে পড়া (এখন `computePnl` আলাদা হিসাব করে — বিক্রির দিনের কেনা দাম রাখার পর বদলাবে); Opening wizard; মাস বন্ধ; হাতে লেখা এন্ট্রি (হিসাবরক্ষক); মাসে একবার ব্যাংক / বিকাশ মেলানো; মালিক দোকানের ওষুধ বাসায় নিলে।

## 13. মাসের হিসাব — খাতার শেষ পাতা, নিজে থেকে (২০২৬-১১-২১)
মালিকের নিয়ম: দোকানে খাতা-কলমে যা হয় শুধু সেটাই অটো — জটিল হিসাবের পাতা নয়।

| কখন | হাতে যা হতো | অ্যাপে এখন |
|---|---|---|
| রোজ | ক্যাশ গোনা, বিকাশ / নগদ মেলানো | দিনশেষ (আগের মতো); ক্যাশ কম / বেশি হলে এখন খাতায় ওঠে ("ক্যাশ গরমিল"), ড্রয়ারের ব্যালান্স গোনা টাকার সমান হয় |
| রোজ / পরে | "ক্যাশ কম কেন?" মনে করে লেখা | মাসের হিসাব → গরমিল → **কারণ বাছুন**: মালিক নিয়েছিলেন / খরচ লেখা হয়নি / কর্মচারী অগ্রিম / জানা নেই — টাকা আবার কাটে না, শুধু ঠিক খাতে যায় |
| মাসে একবার | ব্যাংকের স্টেটমেন্ট বা বিকাশ অ্যাপ দেখে মেলানো | কাজ ▾ → **ব্যাংক / বিকাশ মেলান**: আসল ব্যালান্স লিখুন → পার্থক্য হলে কারণ (চার্জ = খরচ, সুদ / ক্যাশব্যাক = আয়, জানা নেই = গরমিল) → অ্যাপের ব্যালান্স আসলটার সমান |
| মাস শেষে | খাতার শেষ পাতায় মোট বিক্রি, কেনা, খরচ, লাভ, হাতে কত, কে কত পাবে / দেবে | হিসাব → টাকা কোথায় → **মাসের হিসাব** (মাস বাছা যায়; মাসের প্রথম সপ্তাহে গত মাস খোলে) |
| মাস শেষে | "লাভ হলো, টাকা কোথায়?" | **লাভ হলো, কিন্তু টাকা কোথায়?** — লাভ থেকে শুরু করে প্রতিটা ধাপ (স্টকে আটকালো, বাকি বাড়লো, সাপ্লায়ারকে দেনা, লোন, ফ্রিজ কেনা, মালিক তুললেন) = হাতের টাকা কত বাড়লো / কমলো — সবসময় মিলে যায় |
| মাস শেষে | খাতা বন্ধ, পরের পাতায় জের টানা | **মাস বন্ধ করুন** — আগে চেকলিস্ট (দিনশেষ সব দিন, ক্যাশ কমের কারণ, খরচ অনুমোদন, নিয়মিত খরচ, বেতন; ব্যাংক মেলানো ও স্টক গোনা "করা ভালো")। বন্ধের পরে সেই মাসের লেখা বদলায় না, ভুল হলে আজকের তারিখে নতুন লেখা। WhatsApp-এ পাঠানো / প্রিন্ট |

**নমুনা:** ৮ দিন আগে ক্যাশ ৳৫০০ কম (কারণ নেই), ১২ দিন আগে ৳১,২০০ কম ("মালিক নিয়েছেন — লেখা হয়নি"), বিকাশ ১০ দিন আগে মেলানো ✓। ডেমোর টাকার ব্যালান্স একটু বাড়ানো হয়েছে (ক্যাশ ৳২২,৪৫০ · ব্যাংক ৳২,৩২,৩০০ · নগদ ৳১৫,৪২০) যাতে মাসের শুরুর ঘরে মাইনাস না আসে; বাকি ক্যাটালগের স্টক ডেমোতে ৳৫,২০,০০০ ধরা (`fin_books.otherStock`, শুধু ডেমো)। পুরনো বানানো দিনের নাম ছাড়া বাকি খাতায় নগদে ধরা — তাই "পাবো" সবসময় কাস্টমারের আসল বাকির সমান।

**ফাইল:** `F_ledger.monthReport`, `monthText`, `SHORT_REASONS` · `finance/MoneyBook.jsx` (`MonthView`, `BalanceCheckSheet`) · actions `fin_explainShort`, `fin_balanceCheck`, `fin_closeMonth` (+ `monthClosed` guard) · ব্যাকএন্ড: [../backend/changes-2026-11-21.md](../backend/changes-2026-11-21.md) §5।

## 14. টাকার অ্যাকাউন্ট — মালিক নিজে বানান (২০২৬-১১-২১)
সব দোকান এক রকম নয় — কারো বিকাশ / নগদ নেই, কারো তিনটা ব্যাংক অ্যাকাউন্ট। তাই আগে থেকে বাঁধা তালিকা নেই।

- **কোথায়:** সেটিংস → **টাকার অ্যাকাউন্ট** (আগের "টাকা নেওয়ার উপায়"-এর জায়গায়)। হিসাব → কাজ ▾ → "টাকার অ্যাকাউন্ট (যোগ / বন্ধ)" আর অ্যাকাউন্ট ট্যাবের লিংকেও একই তালিকা।
- **আগে থেকে:** ক্যাশ (সবসময় চালু) আর **বাকিতে বিক্রি** (সুইচ — অ্যাকাউন্ট নয়)। বাকি সব মালিক যোগ করেন: "আর কী আছে?" → + বিকাশ / নগদ / রকেট / উপায় / ব্যাংক অ্যাকাউন্ট (ব্যাংক যতগুলো দরকার)। বন্ধ করা কোনোটা আবার চাপলে নতুন না বানিয়ে আগেরটাই চালু হয়।
- **প্রতিটা অ্যাকাউন্টে:** নিজের দেওয়া নাম ("ইসলামী ব্যাংক কারেন্ট"), নম্বর (ঐচ্ছিক), এখন কত আছে (প্রথমবার), "কাউন্টারে কাস্টমার এটাতে টাকা দেন" (একই ধরনের একটাই), ব্যাংকে "কার্ড মেশিন আছে" (তাহলে কাউন্টারে "কার্ড" দেখায়)।
- **চালু / বন্ধ:** বন্ধ করলে কাউন্টার আর সব "কোথা থেকে দিলেন" তালিকা থেকে সরে যায়, পুরনো হিসাব থাকে। টাকা থাকলে বন্ধ হয় না — আগে "অ্যাকাউন্টে টাকা সরান"। ক্যাশ বন্ধ হয় না।
- **কাউন্টার:** বোতাম = ক্যাশ + "কাউন্টারে" দাগ দেওয়া অ্যাকাউন্টগুলো + কার্ড (যদি থাকে) + বাকি (চালু থাকলে) + ভাগে।
- **বাকি সব জায়গা** (সাপ্লায়ারকে টাকা, বাকি আদায়, খরচ, ট্রান্সফার, মালিকের টাকা, লোন, জিনিস কেনা, মাল কেনার "কীভাবে দিলেন", কর্মীর বেতন ও অগ্রিম) নাম ধরে মালিকের নিজের অ্যাকাউন্ট দেখায় — দুই ব্যাংকের কোনটা থেকে দিলেন, ঠিক সেটাতেই কাটে।
- **নমুনা:** DBBL কারেন্ট (কাউন্টারে), সিটি ব্যাংক সঞ্চয়ী (শুধু সাপ্লায়ার পেমেন্টে, ৳৩৫,০০০), বিকাশ ও নগদ মার্চেন্ট, রকেট বন্ধ।
- ব্যাকএন্ড: [../backend/changes-2026-11-21.md](../backend/changes-2026-11-21.md) §6।

**দৈনিক হিসাব সহজ রাখার পরামর্শ (বাস্তবে যা কাজ করে):**
1. কাউন্টারে একটাই বিকাশ / নগদ নম্বর রাখুন (মার্চেন্ট হলে ভালো) — দিনশেষে এক জায়গা দেখে মেলানো যায়।
2. ব্যক্তিগত বিকাশ / ব্যাংক এখানে যোগ করবেন না — দোকানের টাকা আর বাসার টাকা মিশে গেলে হিসাব মেলে না। বাসার জন্য নিলে "মালিক টাকা তুললেন"।
3. রোজ রাতে ক্যাশ গুনে দিনশেষ; সপ্তাহে / মাসে একবার "ব্যাংক / বিকাশ মেলান"।
4. ক্যাশ বেশি জমলে ব্যাংকে রেখে "অ্যাকাউন্টে টাকা সরান" — আয়ও না, খরচও না।
5. যে অ্যাকাউন্ট আর ব্যবহার হয় না, টাকা সরিয়ে বন্ধ করুন — তালিকা ছোট থাকে, ভুল কম হয়।

**যোগ / মুছা (২০২৬-১১-২২):** নতুন = সেকশনের ওপরে ডানে **+ নতুন অ্যাকাউন্ট** → পপআপ ফর্ম: কী ধরনের (বিকাশ / নগদ / রকেট / উপায় / ব্যাংক — দোকানে যেটা একদম নেই সেটা আগে থেকে বাছা থাকে), নিজের দেওয়া নাম, নম্বর, এখন কত আছে, কাউন্টারে কিনা, ব্যাংকে কার্ড মেশিন। একই ধরনের বন্ধ করা একটা থাকলে ফর্ম বলে "আগে থেকেই আছে — চালু করুন" (ব্যাংক ছাড়া — ব্যাংক একাধিক হতেই পারে)। নতুন দোকান শুরু হয় শুধু ক্যাশ দিয়ে (+ বাকির সুইচ); বাকি সব মালিক নিজে যোগ করেন — আগে থেকে বানানো তালিকা নেই (ডেমো দোকানে নমুনা হিসেবে কয়েকটা আছে)। মুছা = অ্যাকাউন্টে চাপ (পেনসিল) → নিচে "অ্যাকাউন্টটা মুছে ফেলুন" — শুধু ভুল করে যোগ করা, কখনো ব্যবহার না হওয়া, ৳০ অ্যাকাউন্ট; লেনদেন হয়ে থাকলে মুছা যায় না (পুরনো হিসাব থাকতে হবে), সুইচ দিয়ে বন্ধ করুন। ক্যাশ ও বাকি সরানো যায় না। **নেওয়া হয়নি:** "শুধু বিক্রিতে / শুধু কেনায়" আলাদা অপশন — "কাউন্টারে" টিকই বলে দেয় কোনটায় বিক্রির টাকা আসে, আর দোকানে ৩–৬টা অ্যাকাউন্ট থেকে বাছা কঠিন নয়; বাড়তি অপশন মানে বাড়তি ভুল।

**যেকোনো প্রতিষ্ঠান (২০২৬-১১-২২):** আগে থেকে বাঁধা "বিকাশ / নগদ / রকেট / উপায়" তালিকা নেই। নতুন অ্যাকাউন্টে শুধু **ধরন** — মোবাইল ব্যাংকিং বা ব্যাংক — আর **অ্যাকাউন্টের নাম** মালিক নিজে লেখেন (বিকাশ, নগদ, উপায়, ট্যাপ, mCash, দ্বিতীয় বিকাশ নম্বর, যেকোনো ব্যাংক)। ফর্ম: ধরন · অ্যাকাউন্টের নাম · নম্বর (ঐচ্ছিক) · বর্তমান ব্যালান্স (ঐচ্ছিক) · কাউন্টারে দেখাবে · চার্জ % (ঐচ্ছিক — মোবাইল ব্যাংকিং / কার্ড মেশিন) · কার্ড মেশিন আছে (শুধু ব্যাংক)।
- ধরন কেন লাগে: মোবাইল ব্যাংকিং হলে কাউন্টারে TrxID-র ঘর আর দিনশেষে "TrxID নেই" দেখা; ব্যাংক হলে কার্ড মেশিন। নাম দিয়ে এটা বোঝা যায় না।
- কাউন্টার: ক্যাশ + "কাউন্টারে দেখাবে" দেওয়া প্রতিটা অ্যাকাউন্ট নিজের নামে আলাদা বোতাম (যেমন "ট্যাপ") + কার্ড (কোনো ব্যাংকে মেশিন থাকলে) + বাকি + ভাগে। নতুন ব্যাংক আগে থেকে কাউন্টারে থাকে না (কাউন্টারে ব্যাংকের টাকা আসে কার্ড মেশিন দিয়ে)।
- দিনশেষ, শিফট বদল, বিক্রির তালিকার ফিল্টার, রিপোর্ট, খাতা — সব জায়গায় প্রতিটা অ্যাকাউন্ট নিজের নামে আসে।
- যাচাই: "ট্যাপ" যোগ → কাউন্টারে বোতাম → ৳১২ বিক্রি → ট্যাপে ৳১২, খাতায় ট্যাপ ডেবিট / ওষুধ বিক্রি ক্রেডিট, দিনশেষে "ট্যাপ ৳১২", হিসাব মিলেছে।

**ডেমোর লাভ বাস্তবের কাছাকাছি (২০২৬-১১-২২):** বাকি ক্যাটালগের লাভের হার ~১৫.৫% থেকে ~১৯.৫% করা হয়েছে (বাস্তব দোকানে ব্র্যান্ডের ওষুধে ১২–১৫%, লোকাল ব্র্যান্ড / সার্জিক্যাল / কসমেটিকসে ২৫–৪০% মিলিয়ে)। ফলে সেপ্টেম্বরে নিট লাভ ৬.৯%, অক্টোবরে ৫.৫% (৳৭.৭২ লাখ বিক্রিতে ৳৪২,২৫১), মালিক মাসে প্রায় পুরো লাভ তোলেন (অক্টোবরে ৳৪১,০০০)। খরচ বদলানো হয়নি (দুই দোকানের ভাড়া ৳২৮,০০০, বেতন ৳৪৯,০০০)। মাসের শুরুর ঘর মাইনাস না হতে ডেমো DBBL ব্যালান্স ৳২,৭২,৩০০। শুধু ডেমোর বানানো ইতিহাস (F_engine.history) — আসল বিল্ডে লাভ আসবে আসল কেনা দাম থেকে।

**টাইমলাইনের নতুন চেহারা (২০২৬-১১-২২):** খাতার পাতার মতো দিন ধরে ভাগ — মাথায় "আজ / গতকাল / ১৯ নভে · ১১টা লেনদেন" আর ডানে সেদিন "এলো ৳X · গেলো ৳Y" (নিজের অ্যাকাউন্টের মধ্যে সরানো বাদ)। বাঁদিকে সরু দাগে প্রতিটা ধরনের নিজের আইকন (বিক্রি, কেনা, খরচ, বাকি আদায়, সাপ্লায়ার, মালিক, লোন, গরমিল …)। কার্ডের বাক্স নেই, হালকা সারি: প্রথম লাইনে ধরন · কী (ডানে +৳ / −৳ / টাকা নড়েনি), দ্বিতীয় লাইনে এক বাক্যে কী নড়লো ("ক্যাশে এলো ৳৬১২ · ওষুধের স্টক কমলো ৳৪৯৮"), তৃতীয় লাইনে সময় আর বিল / মেমো নম্বর (শিরোনামে না থাকলে)। চাপ দিলে আগের মতো বিস্তারিত। নেওয়া হয়নি: একই কথার দুটো ব্যাজ, ডেভেলপার কোড, ওপরে আরেক সারি ফিল্টার বোতাম। ফাইল: finance/MoneyBook.jsx (TimelineView, TimelineRow, movedText, dayName)। শুধু FE।

## 15. হিসাব পাতা নতুন করে সাজানো (২০২৬-১১-২২)
মালিক: "পাতাটা ঘিঞ্জি লাগছে — নন-টেক মানুষ যেন সহজে বোঝেন।" আগে ৯টা দরজা ছিল (৫টা ট্যাব + ৪টা সাব-ট্যাব), লেনদেন দেখার তিনটা জায়গা, ওপরে ৪টা কার্ড যা আবার নিচেও ছিল, আর "কাজ" মেনুতে ৭টা মেশানো জিনিস।

**এখন:** `দিনশেষ` আর `+ লিখুন ▾` — দুটো বোতাম। ৫টা ট্যাব, কোনো সাব-ট্যাব নেই।
| ট্যাব (?tab=) | কী আছে |
|---|---|
| সারাংশ (ডিফল্ট) | ব্যবসার মোট মূল্য, যা আছে / যা দেবো (টাকার ভাগ নিজে থেকে খোলা; কোনো অ্যাকাউন্টে চাপ দিলে লেনদেনে সেই অ্যাকাউন্ট), "অ্যাকাউন্ট যোগ / বদল", এই মূল্য কীভাবে হলো, টাকার পথ, সেবা ফি আয় |
| লেনদেন (`ledger`) | খাতার মতো টাইমলাইন — একটাই জায়গা। অ্যাকাউন্ট বাছলে মাথায় "শুরুতে ৳X → শেষে ৳Y", আর টাকার অঙ্ক শুধু সেই অ্যাকাউন্টের ভাগ। হাতে লেখা খরচ / আয়ের বিস্তারিতে "বদলান / মুছুন" |
| খরচ (`expenses`) | আগের মতো |
| বাকি (`dues`) | আগের মতো |
| মাস শেষ (`month`) | চেকলিস্ট, সারাংশ, লাভ → টাকা, গরমিল, ব্যাংক / বিকাশ মেলান, মাস বন্ধ; নিচে "হিসাবরক্ষকের খাতা" (শুধু অনুমতি থাকলে, `?tab=books`) |

**+ লিখুন ▾:** খরচ · বাকি আদায় · সাপ্লায়ারকে দিলাম · অন্য আয় · টাকা সরানো · মালিক টাকা নিলেন · মালিক টাকা দিলেন · লোন / কিস্তি · দোকানের জিনিস কেনা। নিয়ম: **দেখতে চাইলে ট্যাব, লিখতে চাইলে "+ লিখুন"।**

**সরানো / এক করা:** "অ্যাকাউন্ট ও লেনদেন", "দিনের হিসাব", "টাইমলাইন" → এক "লেনদেন"; "এখন কোথায়" + ওপরের ৪টা কার্ড → এক "সারাংশ"; "টাকার অ্যাকাউন্ট" সারাংশের লিংকে; "ব্যাংক / বিকাশ মেলান" মাস শেষে। কোনো কাজ বা হিসাব হারায়নি। পুরনো লিংক (`?tab=position|accounts|cashflow`) নিজে নতুন ট্যাবে যায়; সাইডবার: সারাংশ · লেনদেন · খরচ · বাকি · মাস শেষ।

**ফাইল:** `Finance.jsx` (পাতা, `+ লিখুন`), `finance/MoneyBook.jsx` (`PositionView`, `TimelineView`, `MonthView`, `BooksView` — এখন আলাদা টুকরো), `menu.js`। শুধু FE — API বদলায়নি।

**ওপরের ৪টা কার্ড ফেরত, চাপ দেওয়া যায় (২০২৬-১১-২২):** সব ট্যাবের ওপরে — মোট টাকা (→ সারাংশ) · ক্যাশ ড্রয়ারে (→ লেনদেন, শুধু ক্যাশ: `?tab=ledger&acc=M:cash`) · কাস্টমার দেবে (→ বাকি, পাবো: `?tab=dues&side=receive`) · সাপ্লায়ারকে দেবো (→ বাকি, দেবো: `?tab=dues&side=pay`)। প্রতিটায় নিচে ছোট লাইন (কত জন কাস্টমার / সাপ্লায়ার)। টাকার অঙ্ক নিজের লাইনে পুরোটা — ফোনেও কাটে না (`MoneyCard` in Finance.jsx)। সারাংশে কোনো অ্যাকাউন্টে চাপ দিলেও একই `?acc=` লিংক।


## 16. আসল জীবনের ৩টা ফাঁক বন্ধ (২০২৬-১১-২২)
মালিকের কথা: "real life need hole add koro"। তিনটাই খাতা-কলমে দোকানদার এমনিতেই করেন — শুধু অ্যাপে জায়গা ছিল না।

**১. প্রথম দিনের হিসাব (Opening):** যেদিন দোকান অ্যাপে আসে, সেদিন দোকানে কত টাকা, কে কত বাকি, কাকে কত দেবেন, দোকানের জিনিস, লোন — একবার লেখা। Setup-এর নতুন ধাপ "টাকা ও বাকি" (৫ / ৮), অথবা পরে হিসাব → সারাংশের হলুদ ব্যানার "প্রথম দিনের হিসাব লিখুন" (লেখা হয়ে গেলে ব্যানার চলে যায়; ডেমো দোকানে দেখায় না)। একই ফর্ম: `finance/OpeningMoney.jsx` (`OpeningForm`, `OpeningSheet`)। সেভ = `fin_setOpening`: অ্যাকাউন্টের ব্যালান্স বসে / নতুন অ্যাকাউন্ট তৈরি হয়, বাকির কাস্টমার আর সাপ্লায়ার তালিকায় ওঠে, `fin_books.start` = আজ, জিনিস ও লোন `openingAssets / openingLoans`-এ। মালিকের নিজের অংশ খাতা নিজে বের করে (সব − দেনা)। ফর্মে লেবেল সাধারণ নাম — "কাস্টমারের বাকি (আমরা পাব)", "সাপ্লায়ারের পাওনা (আমরা দেব)", "দোকানের জিনিস", "লোন"।

**২. বিক্রির দিনের কেনা দাম:** প্রতিটা বিক্রির লাইনে এখন সেই ব্যাচের আসল কেনা দাম রাখা হয় (`costAmount`, যে ব্যাচ থেকে মাল গেল — FEFO)। পরে ওষুধের দাম বদলালেও পুরনো বিক্রির লাভ বদলায় না। ফেরত এলে স্টক ফেরত যায় সেই বিলের কেনা দামে (`returnLineCost`)। পুরনো বিক্রিতে (`costAmount` নেই) আগের মতো ওষুধের কেনা দাম।

**৩. মালিক দোকানের ওষুধ বাসায় নিলেন:** স্টক ঠিক করুন → কমান → কারণ **"মালিক নিজে নিলেন"** (শুধু কমানোয় দেখায়)। খাতায় লেখা হয় কেনা দামে **মালিকের নেওয়া (সংসার)** — দোকানের লোকসান নয়, তাই লাভ কমে না, আর "মালিক কত নিলেন"-এ যোগ হয়। লেনদেনে দেখায় "মালিক নিজে নিলেন — Napa 500"।

**যা ইচ্ছা করে করা হয়নি:** Opening পরে বারবার বদলানো (একবার লেখা; ভুল হলে ব্যালান্স মেলান / নতুন লেখা) · বাকির কাস্টমারের পুরনো বিল-বাই-বিল ইতিহাস (মোট বাকিই যথেষ্ট, খাতাতেও তাই থাকে)।
