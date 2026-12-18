# Customers, Dues & Loyalty — কাস্টমার, বাকি ও পয়েন্ট
**Portal:** Pharmacy · **Menu:** কাস্টমার (Customers & Patients); bottom nav "কাস্টমার" for pharmacist/cashier/sales_staff · **Routes:** `/pharmacy/customers` (tabs: কাস্টমার · রিফিল আসছে · পয়েন্ট ও গ্রুপ · পাঠানো SMS) · **Who:** SELLERS; credit terms change: MGMT (proposed) · **Plan/add-on:** all plans; SMS needs SMS credit (add-on `sms`) · **MVP phase:** 1 (customers, বাকির খাতা, due collection, due SMS, refill reminders) · 2 (loyalty points, groups, occasions/greetings)

## 1. What it does
The shop's customer book (বাকির খাতা) and patient profile. For each customer: current বাকি, credit limit, default discount, first-due date, purchase history (counter + online orders), linked patient profiles (family by phone: allergy, chronic disease, current medicines, refills). Staff collect dues (টাকা জমা নিন), send due reminder SMS (one or all), manage refill reminders created at POS, and run a simple loyalty programme (1 point per ৳100, 1 point = ৳1) with redeem codes, customer groups and birthday/anniversary greetings.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab কাস্টমার (`customer-list`) | Search, due filter, list with due badge, overdue (>30 days) highlight, total due | Open customer · নতুন কাস্টমার |
| Quick add (FormPopover / `P1_CustomerPicker` QuickAdd) | Phone (optional, dup check), round photo (optional), name, ঠিকানা (optional), আগের বাকি (optional — old khata due; limit rises to cover it), credit limit, default discount % | Save |
| Bulk due SMS | Template preview (`SMS_TEMPLATES.due`), skip list | সব বাকিদারকে SMS দিন |
| Customer DetailDrawer → বাকি | Big due, limit, since, default discount; কল / SMS (template preview) / শর্ত (limit + default discount FormPopover); টাকা জমা নিন (`customer-collect`); points card | Collect |
| → রোগীর প্রোফাইল | Patient(s) with same phone: allergy, chronic, current meds, prescriptions | Refill SMS |
| → কেনাকাটা | Counter invoices + online orders | Open invoice |
| Tab রিফিল আসছে | Prescription refills (from `prescriptions`/`followups`) + POS refill reminders (`sales_refills`) due soon | SMS পাঠান / বন্ধ |
| Tab পয়েন্ট ও গ্রুপ | Rules popover (৳ per point, point value, min redeem), issued codes (ব্যবহার হয়েছে / বাতিল), top members by tier (সাধারণ/সিলভার/গোল্ড), groups | group SMS |
| Group sheet | Name, note, group discount %, members | Save / delete |
| Points card (in drawer) | Balance, tier, lifetime, used, redeem → code `LOY-XXXX`, group chips — own drawer tab "পয়েন্ট ও গ্রুপ" | ছাড় নিন |
| Tab পাঠানো SMS | Log: to, phone, kind (বাকি/রিফিল/রসিদ/মালিকের সারাংশ/কোটেশন/শুভেচ্ছা/গ্রুপ), text, time | — |

## 3. User flows
1. **Collect due (cashier):** customer → বাকি → টাকা জমা নিন → amount + method (Cash/bKash/…) → server writes a payment + ledger entry, reduces due, (cash) adds to the open register's expected cash, prints a money receipt; SMS "টাকা পেয়েছি" optional. **2026-11-27:** no SMS per জমা / বাকি bill any more — they wait in `aw_duePending` and go as ONE SMS per customer at day close (or next morning): "আজ বাকিতে নিলেন ৳… জমা দিলেন ৳…। এখন মোট বাকি ৳…"; voided / returned / moved items drop out at send time (`liveDuePending`). The drawer shows "দিনশেষে এক SMS-এ যাবে: …". Backend: changes-2026-11-26.md §POS-৯.
2. **Due reminder:** SMS → preview `প্রিয় {name}, Shifa Pharmacy-তে আপনার বাকি {due}…` → send (queued, logged); bulk: all customers with due, untick to skip.
3. **Edit (was "শর্ত", 2026-11-25):** row ⋮ → এডিট, or drawer → এডিট → the add form filled in (name, phone, photo, ঠিকানা, আগের বাকি, limit, default discount) → saved + audit "Customer edit" (only changed fields; photo logged as "changed"). Phone already on another customer → refused. Changing আগের বাকি moves today's due by the difference (fix for a typo), the form says "এখনকার বাকি ৳… → ৳… হবে". POS auto-applies the discount when the customer is chosen.
3a. **Who can do what (permission keys, like core crm-leads):** add / edit name-phone = sellers; limit + discount, আগের বাকি, remove = managers; table in docs/cross/ui-by-permission.md §৪ "কাস্টমার পেজ".
3b. **Remove (= মুছুন, never a hard delete):** row ⋮ → লিস্ট থেকে সরান, drawer bottom button, or "একসাথে বাছুন" → select many → লিস্ট থেকে সরান. Customers with বাকি are skipped and named in the confirm. Bills / khata / history stay; filter "ধরন: লিস্ট থেকে সরানো" → আবার লিস্টে আনুন (single or many).
4. **Refill reminders:** created by POS after-sale prompt ("রিফিল রিমাইন্ডার চালু করবেন?", chronic categories default 30 days); on `remind_on` the scheduler sends the refill SMS; staff can send now or switch off.
5. **Redeem points:** points card → ছাড় নিন (≥ min 100) → server issues one-time code `LOY-K7Q2` worth ৳ value → cashier applies as bill discount in POS → code marked used (should be automatic, see rules).
6. ~~Greetings~~ — **removed 2026-11-23** (owner): a shop never knows customers' birthdays and greeting SMS costs money. If ever wanted: only from a Patient-app user's own profile date, as a free in-app notification — never typed by the shop, never SMS.

## 4. Business rules
- Walk-in customer (id 0 / `is_walk_in`) never carries due.
- Phone is unique per tenant (digits-only compare); quick add with an existing phone returns the existing customer ("আগে থেকেই আছেন").
- **Due is a ledger, not a field:** `due = Σ ledger (sale_due + opening − payment − return_credit − void_reversal)`; cached `customers.due_amount` updated in the same transaction. `due_since` = date of the oldest unpaid entry (FIFO); cleared when due = 0 (prototype never clears `since`).
- Aging buckets 0–30 / 31–60 / 60+ days from `due_since`; notification "N জনের বাকি ৩০ দিনের বেশি".
- **Credit limit** enforced at POS (`due + new_due > limit` needs `credit_limit` permission or manager PIN); limit 0 = no credit allowed for that customer (prototype treats 0 as limit 0 → any due blocked).
- Collection can't exceed due (or excess becomes advance — open question). Methods follow Settings → Payments.
- Default discount % per customer feeds POS cap (`capNow = max(role cap, customer discount)`).
- **Loyalty:** `points = floor(invoice_total / per_taka) × points` for non-voided sales of named customers; returns subtract `floor(return_amount / per_taka)`; balance = opening + earned − returned − redeemed (non-cancelled). Tier from lifetime points: গোল্ড ≥500, সিলভার ≥250, সাধারণ. Redeem ≥ `min_redeem` and ≤ balance; value = points × point_value; cancelling a code returns the points.
  Prototype earns points on the full total even when unpaid (due) — decide whether due sales earn points before payment.
- Redeem code must be validated by POS (customer match, status issued, single use) and consumed with the sale; today it's manual.
- Group discount % exists but POS never applies it (only per-customer default discount).
- SMS only to valid 11-digit BD mobiles; costs SMS credit; logged with kind; respects Settings `notify.sms` and `notify.dueReminder`.
- Patient profile data (allergy, chronic, meds) is health data → visible only to SELLERS of this tenant; never shown to other pharmacies.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `customers` | id, pharmacy_id, name, phone (normalized), is_walk_in, credit_limit, default_discount_pct, due_amount (cache), due_since, points_balance (cache), created_by, created_at | unique (pharmacy_id, phone); soft delete; prototype `customers` + `sales_customerTerms` |
| `customer_ledger_entries` | id, customer_id, type (`opening`/`sale_due`/`payment`/`return_credit`/`void_reversal`/`adjustment`), amount (+ owe / − paid), ref_type/ref_id, money_account_id, method, by_user_id, register_session_id, at | source of due + aging |
| `customer_patients` | customer_id, patient_id | link to platform patient by phone (+consent) |
| `loyalty_settings` | pharmacy_id, per_taka, points, point_value, min_redeem, enabled | `wf_loyalty` |
| `loyalty_entries` | customer_id, type (`opening`/`earn`/`return`/`redeem`/`cancel`), points, ref_type/ref_id, at | `wf_pointsOpening` + derived |
| `loyalty_redemptions` | id, customer_id, code (unique), points, value, status (`issued`/`used`/`cancelled`), sale_id, by_user_id, at | `wf_redemptions` |
| `customer_groups`, `customer_group_members` | id, pharmacy_id, name, note, discount_pct / group_id, customer_id | `wf_groups` |
| `greetings_sent` | customer_id, kind, year, sms_id | `wf_greeted` |
| `refill_reminders` | id, pharmacy_id, sale_id, customer_id, name, phone, medicine_id, days_supply, remind_on, status (`scheduled`/`sent`/`off`), sent_at | `sales_refills` |
| `sms_messages` | id, pharmacy_id, to_name, phone, kind (`due`/`refill`/`receipt`/`owner_summary`/`quote`/`group`/`redirect`), text, ref_type/ref_id, status (`queued`/`sent`/`failed`), gateway_id, cost, queued_at, sent_at | `sales_smsLog` (+ `pc_reminders` timestamps should log here too) |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/customers?q=&filter=due|overdue&page=` | — | list + total due | sell |
| POST | `/api/v1/pharmacy/customers` | name, phone, credit_limit, default_discount_pct | customer or existing (`sales_addCustomer`) | sell |
| PATCH | `/api/v1/pharmacy/customers/{id}` | name, phone, credit_limit, default_discount_pct | customer + audit (`sales_updateCustomer`) | MGMT for limit/discount (proposed) |
| GET | `/api/v1/pharmacy/customers/{id}` | — | profile, due, aging, patients, history, points | sell |
| GET | `/api/v1/pharmacy/customers/{id}/ledger` | — | ledger rows | sell |
| POST | `/api/v1/pharmacy/customers/{id}/payments` | amount, method, note | payment + new due + receipt (`receiveCustomerPayment` / `stk_recordPayment` partyType customer) | sell |
| POST | `/api/v1/pharmacy/sms` | to, phone, kind, text, ref | queued sms (`sales_sendSms`) | sell + addon `sms` |
| POST | `/api/v1/pharmacy/sms/bulk` | rows[] or `{kind:'due', template, skip[]}` | count queued (`sales_sendBulkSms`) | MGMT/sell |
| GET | `/api/v1/pharmacy/sms?kind=&page=` | — | log | sell |
| GET/POST/PATCH | `/api/v1/pharmacy/refill-reminders` (`/{id}` status) | rows / status | (`sales_addRefills`, `sales_setRefillStatus`) | sell |
| GET/PUT | `/api/v1/pharmacy/loyalty/settings` | per_taka, point_value, min_redeem | settings (`wf_setLoyalty`) | MGMT |
| POST | `/api/v1/pharmacy/customers/{id}/redemptions` | points | `{code, value}` (`wf_redeemPoints`) | sell |
| PATCH | `/api/v1/pharmacy/redemptions/{id}` | status used/cancelled | row (`wf_setRedemption`) | sell |
| CRUD | `/api/v1/pharmacy/customer-groups` (+ `POST /{id}/members/{customerId}` toggle) | name, note, discount_pct | (`wf_saveGroup`, `wf_deleteGroup`, `wf_toggleMember`) | MGMT |
| POST | `/api/v1/pharmacy/greetings/send` | items[{customer_id, kind}] | queued (`wf_markGreeted`) | sell |

## 7. Backend responsibilities (not visible on screen)
- Due payment in a transaction: lock customer row; insert `money_transactions` (in, account by method) + ledger entry; recompute `due_amount`/`due_since`; if Cash at counter → link to open register session.
- Points: listener on `SaleCompleted`/`SaleReturned`/`SaleVoided` writes `loyalty_entries` (queue `default`), updates `points_balance` cache.
- Redeem code: random, unique, single use, optionally expires; consumed inside `SaleService` when used as discount.
- Jobs (queue `sms`): `SendSms` (gateway, retries, cost tracking, SMS credit deduction), `SendRefillReminders` (scheduler daily 10:00: `remind_on = today`, status scheduled → sent), `SendDueReminders` (optional weekly when `notify.dueReminder`), `SendGreetings` (daily 09:00 for today's occasions, if enabled).
- Events: `CustomerPaymentReceived` → receipt SMS (optional), Finance cash flow; `DueOverdue` (daily scan) → in-app notification "N জনের বাকি ৩০ দিনের বেশি".
- Audit: Customer terms (limit/discount change, before→after), Customer merged/deleted, Due adjustment, Loyalty rules changed, Redemption cancelled.
- Privacy: patient profile & SMS text are personal data; mask phone in logs exported outside the tenant.

## 8. Integrations with other modules
- **POS** (picker, default discount, credit limit, due creation, redeem code, refill prompt, receipt SMS), **Returns/Void** (ledger reversals, points), **Finance → Dues** (receivable aging, same payment endpoint), **Day close** (cash collections), **Rx Inbox / patients** (family profiles, refills), **Online orders** (history), **Dashboard** (dues task, overdue notification), **Settings** (SMS/notify switches), **Admin SMS usage** (`adm_smsUsage`).

## 9. Edge cases
- Two customers share a phone (family) → one customer, several patients.
- Collection larger than due → reject or store advance (open).
- Customer with due deleted → block delete while due > 0.
- SMS failure / no credit → status `failed`, retry; UI shows "আটকে গেছে".
- Offline counter: due limit ৳500 (pos.md); due payments offline queued.
- Greeting already sent this year → button shows sent.

## 10. Open questions
- Who may change credit limit/default discount? (prototype: any seller, only audited).
- Do unpaid (due) sales earn points immediately?
- Should group discount apply at POS automatically, and how does it combine with customer default discount and caps?
- Advance/credit balance for customers (overpayment, unused exchange credit)?
- Two payment paths exist: core `receiveCustomerPayment` (no method, no account, no payment row — used by Customers) and `stk_recordPayment` (used by Finance → Dues) — the real API must be one.

## 12. আসা কমেছে (coming less) — 2026-11-23
**Where:** Customers → tab **আসা কমেছে** (`?view=less`, next to রিফিল আসছে) · links from বিক্রির হিসাব → কাস্টমার and a weekly bell line (owner / `view_cost`).
- **Who is listed:** 4+ visits in the last 180 days (regular) and now: **আর আসছেন না** (days since last visit ≥ 3 × usual gap and ≥ gap + 21), **দেরি হচ্ছে** (≥ 1.6 × gap and ≥ gap + 7), or **আসা কমেছে** (last 60 days at half or less of the 120 days before). Usual gap = median days between visits.
- **Not listed:** anyone on the refill list right now (their medicine is due — রিফিল আসছে reminds them). One person, one list.
- **Card:** name, phone, status, "আগে প্রতি ~১০ দিনে আসতেন · শেষ এসেছেন ৩৮ দিন আগে", "মাসে কিনতেন ৳…", usual medicines, বাকি hint ("অনেক সময় বাকির লজ্জায় আসেন না; ফোনে আগে খোঁজ নিন"). Top line: "N জন … আগে মাসে প্রায় ৳…".
- **Actions:** **ফোন** (main — free, personal; marks "ফোন করেছি", hidden 14 days), **SMS** (preview, uses credit, kind `winback`, also hides 14 days), **কী হলো?** → অন্য দোকানে যান / এলাকা ছেড়েছেন / আর ওষুধ লাগে না (off until they buy again) / পরে দেখব (30 days). "সরিয়ে রাখা N জন" with **ফেরত আনুন**.
- **Visits** = bills with that customer (all outlets) + sample older visits `cw_visits` (demo: Selim stopped, Jamal / Nasrin late). Calculation: `portals/pharmacy/auto/comingLess.js`; list UI `auto/ComingLessList.jsx`; slice `mock/slices/customerWatch.js` (`cw_mark`, `cw_unmark`).
- Backend: [../backend/changes-2026-11-23.md](../backend/changes-2026-11-23.md) §8.

## 11. Prototype reference
- **Customer advance (অগ্রিম, built):** money above the due — or a deposit for a medicine to be brought ("নতুন চাহিদা → অগ্রিম নিলেন?", kept as advance even if an old due exists) — is stored on the customer (`customers[].advance`) instead of being lost or kept in memory. POS shows "X-এর অগ্রিম ৳… আছে — বিলে কাটুন" ticked by default (untick to keep it), the totals line shows "− অগ্রিম ৳…", the sale stores `advanceUsed`; any advance left also nets a new due by itself. The cash was counted on the day it was taken (`dueCollections` with `advance`), so `paidBy` subtracts `advanceUsed` — the drawer never counts it twice. Badges "অগ্রিম ৳…" in the customer list, customer sheet and POS picker. Code: `receiveCustomerPayment(customerId, amount, method, note, asAdvance)`, `completeSale({ advanceUsed })` (store.jsx), `Pos.jsx` (`useAdv`), `Requests.jsx` save.
- Files: `src/portals/pharmacy/Customers.jsx` (`CustomerSheet`, `SmsPopover`, `PointsCard`, `LoyaltyTab`, `GroupSheet`, `RulesPopover`), `P1_CustomerPicker.jsx`, `P1_AfterSale.jsx` (`RefillPrompt`).
- Actions: `receiveCustomerPayment` (store.jsx); `sales_addCustomer`, `sales_updateCustomer`, `sales_sendSms`, `sales_sendBulkSms`, `sales_addRefills`, `sales_setRefillStatus` (pharmacySales.js); `stk_recordPayment` (pharmacyStock.js); `wf_setLoyalty`, `wf_redeemPoints`, `wf_setRedemption`, `wf_saveGroup`, `wf_deleteGroup`, `wf_toggleMember`, `wf_setOccasion`, `wf_markGreeted` (workforce.js); `pcSendReminder` (pharmacyCare.js); helpers `loyaltyOf`, `TIERS`, `daysToNext`.
- data-tour: `customer-list`, `customer-collect`.
- Demo: customers 1–5 (Md. Selim ৳3,150 over limit ৳3,000, 37 days), `sales_customerTerms {1:5%, 4:7%, 5:5%}`, `RF-11/12`, `RD-1`, groups G1–G3, `SMS-70/71`.

## আপডেট ২০২৬-১১-২৭: বাকি আদায়
- দ্রুত কাজের অঙ্কের বাটন: পুরো · ৫০০ · ২০০ · ১০০; বার্তায় এখন কত বাকি; ফিরিয়ে নেওয়া = "ফিরিয়ে নিন" (৫ সেকেন্ড)।
- "মোট বাকি" এক সংখ্যা সব জায়গায় — কাস্টমারদের খাতার যোগফল (হোম, কাস্টমার পাতা, বিক্রির খাতা)।
