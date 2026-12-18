# Register / Day Close — রেজিস্টার / দিনশেষ
**Portal:** Pharmacy · **Menu:** বিক্রি → রেজিস্টার / দিনশেষ (perm `close_register`, roles SELLERS + accountant) and হিসাব → দিনশেষ (MGMT + accountant) · **Routes:** `/pharmacy/day-close` (+ register prompt inside POS) · **Who:** open: any seller; close: `close_register` (Owner, Co-owner, managers, Accountant, Cashier by default) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
Controls the cash drawer (ক্যাশ ড্রয়ার) of a counter for one shift/day. The shift starts with opening cash; during the day staff record cash in/out (with reason) and small expenses; at the end they count the drawer and enter bKash/Nagad/Rocket/Card totals from the merchant statements. The system shows expected vs counted per payment method, the difference, per-cashier summary, overrides used, and on close sends the owner an SMS summary. POS can't sell while the register is closed.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Closed state card | "নতুন শিফট — ক্যাশ ড্রয়ার খুলুন" + opening cash (big input) | ক্যাশ ড্রয়ার খুলুন |
| KPI row | মোট বিক্রি (bills), বাকিতে বিক্রি, মোট লাভ, খরচ | — |
| Payment-wise closing card (`dayclose-count`) | Rows Cash / bKash / Nagad / Rocket / Card: হিসাবে (expected) vs গুনে / স্টেটমেন্টে (counted) with ✓ or ±diff; বাকিতে বিক্রি | Enter counts |
| Cash in / out (FormPopover next to "ঢোকানো" / "তোলা") | Amount + reason chips/free text | Save |
| Expense quick add (FormPopover) | Head + amount, paid from drawer | Save |
| Cashier summary | Per cashier: bills, total, cash, digital, due | — |
| Overrides this shift | Discount/PIN approvals since opening | — |
| Close button + blockers | Needs counted cash, `close_register`, no unsynced offline work | দিন বন্ধ করুন |
| Close confirm Modal | Summary + SMS preview to owner | হ্যাঁ, বন্ধ করুন |
| History list + DetailDrawer | Past closings (date, opened/closed, expected, counted, diff, invoices, closed by) | View |

## 3. User flows
1. **Open (morning, cashier):** POS or Day close → opening cash ৳2,000 → server creates a register session (status `open`) for outlet + counter; audit "Register open".
2. **During the day:** cash sales add to expected cash; "ক্যাশ ঢোকানো" (e.g. change from bank) / "ক্যাশ তোলা" (owner took ৳5,000) with reason; small expense paid from the drawer ("চা-নাস্তা ৳120").
3. **Close (night):** cashier counts drawer → types counted; enters bKash/Nagad/Card from statements (empty = expected). Diff shown per method.
4. Blockers: offline queue not empty → "অফলাইন কাজ এখনো সার্ভারে যায়নি" (open POS, go online); no `close_register` permission → ask manager.
5. Confirm → server freezes the session totals, stores method breakdown and diff, status `closed`, sends owner SMS summary (queued), writes audit. POS now prompts to open a new session.

## 4. Business rules
- **Doctor's money in the drawer:** visit fees taken at the counter for an online doctor (`services.kind = visit_fee`) are shown under the expected cash as "এর মধ্যে ডাক্তারের ভিজিট ফি ৳X — এটা আপনার আয় নয়" and added to the owner SMS. They are paid to the doctor per the doctor ↔ pharmacy agreement (prepay or on account, weekly/monthly) from ডাক্তার নেটওয়ার্ক → হিসাব; they never count as pharmacy income (money.js already excludes them).
- **Blind count for staff:** only owner, co-owner, general/branch manager, manager and accountant (`SEE_EXPECTED`) see "ড্রয়ারে থাকার কথা" and the expected cash. Cashiers see "আগে ড্রয়ারের টাকা গুনে লিখুন" and, after entering, only "মিলেছে ✓" or the difference. Staff without `view_cost` see digital collections instead of profit. Real build: the API must not send `expected` to those roles.
- **Note counter:** "নোট ধরে গুনুন" opens ৳1000/500/200/100/50/20/10/5/2/1 × count boxes; the total fills "গুনে পাওয়া টাকা". Store the note breakdown with the closing (`register_closings.denominations json`).
- **Earlier day still open:** if the open register started before today, an amber banner explains that two days are mixing and asks to count and close now, then open today. Dashboard "আজকের কাজ" shows "DD/MM-এর দিনশেষ করুন" instead of "ক্যাশ ড্রয়ার খুলুন". Real build: nightly job flags registers open > 18 h and SMSes the owner.
- One open session per counter (outlet + device/counter code). Sale requires an open session; sale stores `register_session_id`.
- Shift = sales with `sold_at` between `opened_at` and `closed_at`, excluding voided.
- **Expected cash** = opening_cash + Σ cash received on sales (Cash payment rows net of change; split Cash parts) + cash_in − cash_out − expenses paid from the drawer − cash refunds (already recorded as cash_out) + cash due collections at the counter *(must include — prototype misses it)*.
  Prototype formula: `openingCash + paidBy('Cash') + cashIn − cashOut − all of today's expenses` — subtracts expenses paid from bank/MFS too (bug) and ignores counter due collections.
- **Expected per non-cash method** = Σ that method's payment rows in the shift (`paidBy`).
- `diff = counted − expected` per method; |diff| ≥ ৳1 = mismatch (red); shown in SMS ("অমিল: ক্যাশ −৳40").
- Mismatch reason: help text says "কম/বেশি থাকলে কারণ লিখুন" — required when |cash diff| ≥ ৳1 *(proposed; prototype has no field)*.
- Close requires: `close_register`, counted cash entered, no pending offline sync for that counter, (proposed) no open held carts warning.
- After close the session is immutable; corrections via a new "closing adjustment" entry by owner/accountant (audit).
- Cash in/out need a reason; cash out above a threshold needs manager (proposed — reuse `approve_expense` limit).
- Owner SMS on close if Settings `notify.ownerDaily` (time `ownerTime` 22:00 is for the scheduled daily summary).
- Opening cash suggestion = last closing counted cash − cash moved to bank (proposed; prototype default ৳2,000).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `register_sessions` | id, pharmacy_id, outlet_id, pos_device_id / counter_code, closing_no (`CL-…`), status (`open`/`closed`), opened_by, opened_at, opening_cash, closed_by, closed_at, cash_sales, cash_in, cash_out, expenses_cash, refunds_cash, collections_cash, expected_cash, counted_cash, diff_cash, method_breakdown json `{Cash:{expected,counted,diff}, bKash:{…}}`, due_sales, total_sales, gross_profit, invoices_count, overrides_count, mismatch_reason | unique open session per (outlet_id, counter_code); prototype `register` + `sales_closings` |
| `register_cash_entries` | id, register_session_id, type (`in`/`out`), amount, reason, ref_type/ref_id (e.g. sale_return), by_user_id, at | `sales_cashEntries` |
| `expenses` | drawer expenses with `money_account_id = cash` and `register_session_id` | see finance.md |
| `sms_messages` | kind `owner_summary` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/register/current?outlet_id=&counter=` | — | session + live totals (expected per method, cashiers, overrides, offline pending) | sell / `close_register` |
| POST | `/api/v1/pharmacy/register/open` | outlet_id, counter_code, opening_cash | session (`registerOpen`) | sell |
| POST | `/api/v1/pharmacy/register/{id}/cash-entries` | type, amount, reason | entry (`registerCash`) | sell |
| POST | `/api/v1/pharmacy/register/{id}/expenses` | head, category, amount | expense from cash (`addExpense` → should be `fin_addExpense` with account cash) | sell (approval rules from finance) |
| GET | `/api/v1/pharmacy/register/{id}/preview-close` | counted{Cash, bKash…} | expected, diffs, blockers, SMS text | `close_register` |
| POST | `/api/v1/pharmacy/register/{id}/close` | counted{…}, mismatch_reason | closed session (`registerClose`) + queued owner SMS | `close_register` |
| GET | `/api/v1/pharmacy/register/sessions?from=&to=` | — | history | `close_register` / MONEY |

## 7. Backend responsibilities (not visible on screen)
- `RegisterService::close()` in a transaction: lock session; recompute every total from `sale_payments`, `register_cash_entries`, cash expenses, cash collections — never trust client numbers; check blockers (pending offline sync for the device, permission); store snapshot; set `closed`.
- Post drawer money to the books: at close (or per sale) cash/MFS receipts move into `money_accounts` via `money_transactions` so Finance balances are real (prototype keeps counter money "unbooked" and adds it on the fly in `F_engine.balances`).
- Events: `RegisterOpened`, `RegisterClosed` → `SendOwnerDaySummarySms` (queue `sms`), `AggregateDailySales` finalise (queue `reports`), notify owner if |diff| ≥ threshold (push).
- Scheduler: 23:30 daily — sessions still open → reminder notification to outlet manager; optional auto-close disabled by default.
- Audit: Register open (opening cash), Cash in/out (amount, reason), Register close (expected, counted, diff, mismatch reason), Closing adjustment.
- Concurrency: sales posting to a session being closed → lock order session → sale; sale after close gets `register_closed`.

## 8. Integrations with other modules
- **POS** (requires open session, contributes payments), **Returns** (cash refunds → cash out), **Customers/Finance** (counter collections), **Finance** (drawer expenses, money accounts, MFS charges), **Dashboard** (register card, আজকের কাজ open/close tasks), **Offline POS** (sync blocks close), **Notifications** (owner SMS).

## 9. Edge cases
- Register left open overnight → next morning sales still go to yesterday's session; dashboard task "ক্যাশ ড্রয়ার খুলুন" stays undone; prompt to close first.
- Multiple counters in one outlet → one session each; outlet day summary = sum of sessions.
- Card/MFS statement arrives next day → allow close with "expected" and later adjustment.
- Expense paid from bank entered from Day close → must not reduce drawer.
- Offline sale queued on another device → only that device's queue blocks its own session.

## 10. Open questions
- Session = shift or day? (prototype: one session, "শিফট" wording but `sales_closings.date`).
- Is a mismatch reason mandatory and is there a tolerance?
- Should counter due collections (Customers → টাকা জমা) go into the drawer? Today they don't touch the register at all.
- Who can re-open / adjust a closed session?
- Day close uses the simple `addExpense` (no category/account/approval) while Finance uses `fin_addExpense` — unify.

## 11. Prototype reference
- Files: `src/portals/pharmacy/DayClose.jsx`, POS register prompt in `Pos.jsx`, `pos/logic.js` `counterSummary`.
- Actions: `registerOpen`, `registerCash`, `registerClose` (pharmacySales.js); `addExpense` (store.jsx); `sales_sendSms` (owner_summary).
- State: `register { openedAt, openingCash, cashIn, cashOut, status, openedBy, closedAt }`, `sales_cashEntries`, `sales_closings` (`CL-900…898`), `sales_offQueue`.
- data-tour: `dayclose-count`.

- **Per outlet (2026-11-14):** each outlet has its own drawer (register) and closings; day close counts only that outlet's bills, cash in/out, due collections and expenses. Not available in the owner's "সব আউটলেট" view (asks which outlet). See cross/tenancy-multi-outlet §12.

## আপডেট ২০২৬-১১-১৫: দিনশেষের অটোমেশন
- **দিন কখনো মেশে না, বিক্রি কখনো আটকায় না:** ড্রয়ার আগের দিন থেকে খোলা থাকলে পরের দিনের প্রথম চেকেই (প্রতি মিনিটে চলে) আগের দিন নিজে থেকে বন্ধ হয় — সেই দিনের শেষ মুহূর্তে (রাত ১১:৫৯ — বন্ধের সময়ের পরের বিক্রিও সেই দিনেই থাকে), "গোনা হয়নি" (গোনা = হিসাব, পার্থক্য ০), বন্ধ করেছেন "নিজে থেকে"। আজকের ড্রয়ার আজ রাত ১২টা থেকে আগের দিনের হিসাবের টাকা দিয়ে খোলে (`register.auto`)। নতুন ড্রয়ার কখনো পুরোনো তারিখে খোলে না — খুললে সেটাও "আগের দিনের" দেখাত আর বারবার বন্ধ হতো (১৫ নভেম্বরের চেকে ধরা পড়া বাগ)।
- **কর্মী থাকলে** (বা সেটিং-এ চালু): বন্ধের সময় পার হলে ঘণ্টায় "দিনশেষ বাকি"; দিন নিজে থেকে বন্ধ হলে মালিক SMS পান কার শিফট গোনা হয়নি।
- **মালিকের রাতের সারাংশ SMS** বন্ধের সময়ে রোজ একবার — দিনশেষ হোক বা না হোক (হাতে গুনে বন্ধ করলে সেই বিস্তারিত SMS-ই যথেষ্ট, দ্বিতীয়টা যায় না)।
- **পরে গোনা:** আগের দিন ট্যাবে "গোনা হয়নি" দিন → খুলে আসল টাকা লিখুন → পার্থক্য সেভ (`registerRecount`)।
- **সেটিং → বিক্রির কাউন্টার → দিনশেষ:** দোকান বন্ধের সময় (ডিফল্ট ২২:০০) আর "কর্মীরা টাকা গুনে দিনশেষ করবেন" (না বাছলে কর্মী থাকলেই চালু)।
- কোড: `portals/pharmacy/dayCloseCalc.js` (`shiftNumbers` — পাতা আর অটোমেশন একই হিসাব, `autoCloseSummary`, `ownerSummaryText`, `closeAt`, `countRequiredOf`), `ui/AutoRunner.jsx`, ঘণ্টা: `menu.js`।

## আপডেট ২০২৬-১১-২৭: কিছুই বাধ্যতামূলক নয় (মালিক: "mendotory kisu korte na hoy auto hobe ba setting")
- **গোনা ঐচ্ছিক:** মালিক / সহ-মালিক নিজে বন্ধ করলে কখনো গুনতে হয় না। কর্মীর জন্য গোনা লাগবে কিনা = সেটিং "কর্মীরা টাকা গুনে দিনশেষ করবেন" (স্টাফ থাকলে চালু থাকে, বন্ধ করা যায়)। ঘর খালি রেখে "দিনশেষ করুন" → গুনে পাওয়া = থাকার কথা, `uncounted: true`, বন্ধ দিনের drawer-এ "এখন গুনে মিলিয়ে নিন" (registerRecount)। DayClose.jsx `mustCount`।
- **দোকানের দিন, ক্যালেন্ডার নয়:** বন্ধের সময় রাত ১২টার পরে হলে (০০:০০–০৫:৫৯, যেমন ০১:০০) দিন চলে বন্ধের সময় + ১ ঘণ্টা পর্যন্ত — রাত ১২:৩০-এর বিক্রি সন্ধ্যার দিনেই থাকে, নিজে বন্ধও তখন। স্বাভাবিক দোকানে (১০টা) আগের মতো রাত ১২টা। `dayStartOf`, `inShopDay`, `closeAt` (dayCloseCalc.js); AutoRunner, POS, হোম, দিনশেষ একই নিয়মে। সেটিংয়ে বন্ধের সময় ১২টার পরে দিলে এক লাইন বোঝায়।
- **নিজে মনে রাখে:** বাড়তি টাকা মালিকের কাছে না ব্যাংকে — শেষবার যা বেছেছিলেন সেটাই বসে; ড্রয়ারে রাখার টাকা = গতকাল যা রেখেছিলেন। নিজে বন্ধ হওয়া দিনে সব টাকা ড্রয়ারে (`kept` = থাকার কথা)।
- **বন্ধের পরে:** বড় "ড্রয়ার খুলুন"-এর বদলে "আজকের দিনশেষ হয়েছে" কার্ড (বিক্রি, ক্যাশ মিলেছে / গরমিল / গোনা হয়নি, ড্রয়ারে রাখলেন, মালিকের কাছে / ব্যাংকে, পুরো হিসাব)। ড্রয়ার কাল প্রথম বিক্রিতে নিজে খোলে (POS); দরকার হলে "এখনই নতুন শিফট খুলুন"।
- **বন্ধ দিনের হিসাব যোগ মেলে:** শুরু + ক্যাশে বিক্রি + বাকি আদায় + ডাক্তারের ফি + ঢোকানো − তোলা − খরচ − সাপ্লায়ার/স্টাফকে = থাকার কথা; তারপর গুনে পাওয়া, গরমিল, কারণ, ড্রয়ারে রাখলেন, মালিকের কাছে / ব্যাংকে, ডাক্তারের ফি মনে করানো; নিচে শুধু সেদিন ব্যবহার হওয়া বিকাশ/নগদ আর বাকিতে বিক্রি। নতুন closing ফিল্ড: `deskCash`, `toSuppliers`, `doctorFees`, `uncounted`, `auto`।
- **লেখা:** "কারণ", "সাপ্লায়ার" (নিচে "তাঁর খাতায় দেনা কমবে"), "ড্রয়ারে রাখছেন" (নিচে "কালকের খুচরা"), "বাড়তি ৳… রাখলেন" (আগে "বাকি ৳… কোথায় গেল?" — বাকি মানে কাস্টমারের ধার); সারাংশে ৳০-র মাধ্যম আর দুবার গরমিল নেই; মালিক বন্ধ করলে "কারণ খাতায় লেখা থাকবে"।
- **TrxID (২০২৬-১১-২৭):** ঐচ্ছিক; দিনশেষে TrxID-ছাড়া বিলের কথা শুধু সেই মাধ্যমের স্টেটমেন্ট অঙ্ক না মিললে।
- **দিনশেষ না করলে (২০২৬-১১-২৭):** বিক্রি / লাভ / খরচ / বাকি রেকর্ড থেকে ঠিক থাকে। ক্যাশের অঙ্ক ঠিক করতে মাসে একবার হিসাব → "টাকা মেলান" → ক্যাশ (কম হলে: মালিক নিজের জন্য নিয়েছেন / খরচ হয়েছিল, লেখা হয়নি / জানি না)। মাস শেষে দিনশেষ-না-হওয়া দিন কিছু আটকায় না।
