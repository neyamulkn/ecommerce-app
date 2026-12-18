# সাপ্লায়ার / Suppliers (ledger, payments, network)
**Portal:** Pharmacy · **Menu:** সাপ্লায়ার · **Routes:** `/pharmacy/suppliers` · **Who:** MGMT, store, purchase_manager (`PURCHASE`); payments also accountant (Finance) · **Plan/add-on:** local suppliers on all plans; platform connect, deals/credit, shared statements = Pro · **MVP phase:** 1 (ledger + payments); 2 (connect, deals, statements, schemes)

## 1. What it does
Keeps every supplier the pharmacy buys from. A **local** supplier needs only name + mobile and works from day one (বাকির খাতা). Inviting it ("অ্যাপে যুক্ত হতে আমন্ত্রণ") or finding a distributor already on the platform ("Connect") makes it **connected**: orders, dispatch and accounts are seen by both sides, and the monthly statement can be confirmed or disputed. Each supplier has a running ledger (কেনা +, টাকা দেওয়া −, ফেরত −, ক্লেইম ক্রেডিট −), current বাকি (দেনা), payment entry (Cash / bKash / Nagad / Bank / Card), schemes (offers like ১০+১), hot deals, rates and credit terms.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Supplier list | name, ★ preferred, status badge (connected / invited / local), companies, বাকি, last purchase | open · নতুন সাপ্লায়ার |
| New supplier FormPopover/Drawer | name, mobile, companies, opening due | সেভ (duplicate phone → "এই নম্বর আগেই আছে") |
| Find on platform (`P2_SupplierNetwork`) | search platform distributors by company/area (rating, same-day) | Connect request |
| Supplier detail DetailDrawer with ChipTabs | সারাংশ · ডিল · রেট · ক্রেডিট · হিসাব খাতা · অফার · মাসের হিসাব মেলানো · যুক্ত হলে সুবিধা | — |
| সারাংশ | invite box (local), 30-day summary (কেনা / টাকা দেওয়া / ফেরত-ক্রেডিট / বর্তমান দেনা), pay row (amount + method) | টাকা দিন |
| হিসাব খাতা | dated rows with + / − amounts; PDF / WhatsApp | PDF |
| ডিল · রেট · ক্রেডিট | hot deals, last rate per medicine, outstanding vs credit limit, terms days, "আবার অর্ডার" | createPO |
| অফার (schemes) | buy X get Y per medicine/unit, valid till | add scheme |
| মাসের হিসাব মেলানো | shared statement (opening, purchases, payments, returns, closing) | Confirm · Dispute (note) |

## 3. User flows
1. **Day one**: owner adds "SMC Area Dealer, 01555-667788, opening due ৳1,450" → purchases on credit → ledger grows.
2. **Pay supplier**: সারাংশ → ৳15,000 Bank ref RMD-5311 (Rahman-এর সবচেয়ে পুরোনো বিল) → payment row, bank account −15,000, due falls.
3. **Invite**: local supplier → invite SMS → supplier claims profile by OTP → all old ledger rows attach to its account ("কিছু মুছবে না") → status connected.
4. **Connect existing distributor**: Find suppliers → "Tasnim Pharma Distribution" → Connect request → distributor accepts → new connected supplier with default terms.
5. **Statement**: month end → distributor shares ST-1-09 (closing ৳30,000) → pharmacy compares with its ledger → Confirm, or Dispute with note → supplier replies.
6. **Scheme**: অফার → "Orsaline ১০ Box এ ২ Box ফ্রি, valid 60 days" → purchase screen suggests it.

## 4. Business rules
- Supplier identity per tenant: unique normalized phone (`digits only`); name + phone required; companies optional (used for routing claims/reorders).
- **Balance is derived from the ledger**: `due = Σ ledger amounts` (purchase +, payment −, return −, claim/challan credit −, opening +, correction ±). Stored `due` is only a cached column updated in the same transaction. Negative due = supplier owes us (advance / refund) — never clamped.
- Payment: amount > 0; method ∈ enabled payment methods; maps to a finance account (Cash → cash, bKash → bkash, Nagad → nagad, Bank/Card → bank); account balance can't go below 0 unless the setting allows overdraft; reference optional.
- Payment allocation: FIFO against oldest unpaid purchases (for aging); explicit allocation to a purchase optional.
- Preferred supplier: at most one preferred per company (used by reorder, claims, network demand ranking preferred → connected → local).
- Credit terms (`credit_limit`, `terms_days`) are the supplier's terms to us: show overdue purchases (date + terms passed) and over-limit warning; they do not block purchases.
- Schemes: `buy_qty ≥ 1`, `free_qty ≥ 1`, unit from the medicine pack, `valid_till ≥ today`.
- Statement (connected only): built by the supplier side from both ledgers; pharmacy answer `confirmed | disputed(note)`; both sides see the same numbers.
- **One shared book with a connected supplier** (one event → both sides): purchase / GRN → supplier invoice (+ collection for the part paid at once); pharmacy payment → supplier collection; purchase return / expiry claim / challan credit → supplier credit note. Each moves the pharmacy's `due` and the supplier's outstanding for that pharmacy by the same amount. A collection **written by the supplier** (MR took cash) is `pending` and moves nothing until the pharmacy taps **ঠিক আছে** (→ payment out of that account + both dues fall) or **মেলেনি** (disputed, nothing moves). Overview shows "দুই খাতা মিলেছে — সাপ্লায়ারের খাতাতেও বাকি ৳…" or the two numbers when they differ. Local suppliers: only our ledger.
- Connect: a platform distributor becomes a supplier only after it accepts; on accept, link `platform_supplier_id`, default terms (credit ৳15,000, 7 days) until edited.
- Glossary: সাপ্লায়ার, বাকি (due), টাকা দিন (pay), পেইড, চালান.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `suppliers` | `id`, `pharmacy_id`, `name`, `phone`, `phone_normalized`, `companies` json (or `supplier_companies`), `status` (local/invited/connected), `platform_supplier_id` null, `is_preferred`, `eta_text`, `same_day`, `due_cached`, `last_purchase_at`, `deleted_at` | unique `(pharmacy_id, phone_normalized)` |
| `supplier_ledger_entries` | `id`, `pharmacy_id`, `supplier_id`, `at`, `kind` (opening/purchase/payment/return/expiry_credit/correction), `amount` signed, `ref_type`, `ref_id`, `note`, `created_by` | append-only; index `(supplier_id, at)` |
| `payments` (finance) | `id`, `pharmacy_id`, `number` (PAY-81), `dir` (in/out), `party_type` (supplier/customer/expense/other), `party_id`, `amount`, `method`, `account_id`, `ref`, `note`, `at`, `created_by` | shared with customers/finance |
| `payment_allocations` | `payment_id`, `purchase_id`, `amount` | FIFO aging |
| `finance_accounts` | `id`, `pharmacy_id`, `code` (cash/bank/bkash/nagad), `name`, `type`, `balance_cached` | see finance.md |
| `supplier_terms` | `supplier_id`, `credit_limit`, `terms_days` | |
| `supplier_deals` | `id`, `platform_supplier_id`/`supplier_id`, `medicine_id`, `unit_code`, `rate`, `note`, `valid_till` | hot deals (published by distributor) |
| `supplier_schemes` | see purchase.md | |
| `platform_suppliers` (global) | `id`, `name`, `area`, `zone_id`, `companies`, `phone`, `rating`, `same_day` | distributor orgs (supplier portal) |
| `supplier_connect_requests` | `id`, `pharmacy_id`, `platform_supplier_id`, `status` (pending/connected/declined), `supplier_id` null, `at` | |
| `supplier_invites` | `supplier_id`, `phone`, `token`, `sent_at`, `claimed_at` | OTP claim |
| `supplier_statements` | `id`, `platform_supplier_id`, `pharmacy_id`, `month`, `opening`, `purchases`, `payments`, `returns`, `closing`, `shared_at` | |
| `supplier_statement_responses` | `statement_id`, `status` (confirmed/disputed), `note`, `at`, `by` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/suppliers` | `q`, `status` | `SupplierResource[]` (due, preferred) | `suppliers.view` |
| POST | `/api/v1/pharmacy/suppliers` | `name`, `phone`, `companies[]`, `opening_due` | `SupplierResource` / 409 duplicate | `suppliers.manage` — `stk_addSupplier` |
| PATCH | `/api/v1/pharmacy/suppliers/{id}` | `name`, `companies`, `is_preferred`, terms | resource | `suppliers.manage` |
| GET | `/api/v1/pharmacy/suppliers/{id}/ledger` | `from`, `to` | rows + running balance + 30-day summary | `suppliers.view` |
| GET | `/api/v1/pharmacy/suppliers/{id}/ledger.pdf` | range | PDF | `suppliers.view` |
| POST | `/api/v1/pharmacy/suppliers/{id}/payments` | `amount`, `method`, `ref`, `note`, `allocations[]?` | `PaymentResource` | `suppliers.pay` (PURCHASE mgmt + accountant) — `stk_recordPayment` / `paySupplier` |
| POST | `/api/v1/pharmacy/suppliers/{id}/invite` | — | `{ sent: true }` | `suppliers.manage` — `inviteSupplier` |
| GET | `/api/v1/pharmacy/platform-suppliers` | `q`, `company`, `area` | list | `suppliers.view` + Pro |
| POST | `/api/v1/pharmacy/platform-suppliers/{id}/connect` | — | `ConnectRequestResource` | `suppliers.manage` — `stk_requestConnect` |
| GET/POST | `/api/v1/pharmacy/suppliers/{id}/schemes` | `medicine_id`, `unit_code`, `buy_qty`, `free_qty`, `note`, `valid_till` | `SchemeResource` | `suppliers.manage` — `stk_addScheme` |
| GET | `/api/v1/pharmacy/suppliers/{id}/deals` | — | deals, last rates, credit usage | `suppliers.view` |
| GET | `/api/v1/pharmacy/supplier-statements` | `month` | statements | `suppliers.view` |
| POST | `/api/v1/pharmacy/supplier-statements/{id}/answer` | `status`, `note` | response | `suppliers.manage` — `stk_answerStatement` |
| (supplier portal) POST | `/api/v1/supplier/connect-requests/{id}/accept` | — | — | supplier — `stk_acceptConnect` (demo) |

## 7. Backend responsibilities (not visible on screen)
- `SupplierLedger` service = only writer of `supplier_ledger_entries` and `suppliers.due_cached` (row lock on supplier). Called by purchase, GRN, purchase return, claims/challans, payments, opening.
- `SupplierPaymentService::pay()` — one transaction: payment row, ledger −amount, finance account movement (lock account row), FIFO allocations.
- Invite claim: OTP verified by supplier portal → `suppliers.platform_supplier_id` set; ledger history becomes visible to the supplier (read-only on their side).
- Statement generation job `supplier-statements:monthly` (1st of month 06:00, queue `reports`) for connected pairs; reminder if unanswered after 7 days.
- Scheduler: `suppliers:payables-overdue` daily 09:00 — purchases past terms → owner digest "সাপ্লায়ারের বাকি সময় পার"; `supplier-deals:expire` daily.
- Events: `SupplierPaid` → connected supplier notification + receipt; `SupplierConnected`; `StatementDisputed` → supplier.
- Policies: `SupplierPolicy` (view/manage/pay); payments hidden from cashier/sales roles.
- Audit: supplier added/edited, payment (amount, method, account), statement answer, preferred change, invite.
- Performance: ledger running balance via window function, paginated by date.

## 8. Integrations with other modules
- Purchase / GRN (+), Purchase returns / claims / challans (−), Finance (payments, accounts, dues aging "বাকি হিসাব"), Purchase orders (connected supplier requests/offers), Requests (demand routing by company), Stock reorder (preferred supplier), Supplier portal (connect, statements, deals, MRP feed).

## 9. Edge cases
- Overpayment → negative due shown as "সাপ্লায়ারের কাছে পাবেন ৳…".
- Same supplier added twice with different phones → manual merge tool (owner) moving ledger rows.
- Invited supplier never joins → stays local; invite resend after 7 days.
- Payment from an account with insufficient balance → 422 "ক্যাশে এত টাকা নেই" (unless overdraft on).
- Statement numbers differ from pharmacy ledger → show difference rows before confirm.

## 10. Open questions
- Ledger visibility for connected suppliers: full history from day one, or only from connection date?
- Do supplier credit limits ever block purchases (BNPL-style financing mentioned in deals)?
- Supplier advance payments (before purchase) — allowed?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/Suppliers.jsx` (`SupplierDetail`, `InviteBox`, `useLedger`, `LedgerSummary`, `Ledger`, `Schemes`, `Statement`, `Benefits`), `P2_SupplierNetwork.jsx` (find + `P2DealsCredit`), `flows/Connections.jsx` (`SupplierHotDeals`).
- Actions: `stk_addSupplier`, `stk_recordPayment`, `stk_addScheme`, `stk_answerStatement`, `stk_requestConnect`, `stk_acceptConnect` (pharmacyStock); `paySupplier`, `inviteSupplier` (store).
- State: `suppliers` (`src/mock/data.js`: 1 Rahman connected ★ due 18,500 … 5 SMC local), `stk_payments` (PAY-81…84), `stk_supplierTerms`, `stk_schemes`, `stk_platformSuppliers` (PS-1…6), `stk_connectRequests`, `statements` (ST-1-09, ST-2-09 in `trade.js`), `stk_statementResults`, `stk_accounts`.
- **Supplier advance (built):** supplier `due` is no longer clamped at 0 — paying more (or a return credit bigger than the due) leaves a negative due shown as "অগ্রিম দেওয়া ৳…" (list, detail, summary "বেশি দেওয়া টাকা হারায়নি — পরের কেনায় নিজে থেকে কেটে যাবে", purchase badge); the next purchase nets it. Total "দেনা" counts only positive dues. Shared supplier book outstanding also goes negative the same way.
- **Cheques (built):** "টাকা দিন" → method চেক → cheque no + date (post-dated allowed) → `stk_issueCheque`: due falls now (supplier accepted it; connected supplier gets a Cheque collection), bank does NOT move. `ChequeAlerts` on the Suppliers page + Dashboard task "চেক — ব্যাংকে টাকা রাখুন / ফলাফল দিন": cheques due within 2 days with "ব্যাংকে আছে ৳X · লাগবে ৳Y" (red + "আজই জমা দিন" when short); on/after the date one tap **ক্লিয়ার হয়েছে** (bank −amount) or **ফেরত এসেছে** (due comes back on both books, ledger row "চেক ফেরত"). Seeds CHQ-6 (ABC, date passed) and CHQ-7 (Karim, tomorrow). Code: `pharmacyStock.js` (`stk_cheques`, `stk_issueCheque`, `stk_chequeStep`, `METHOD_ACCOUNT.Cheque`), `Suppliers.jsx` (`chequesToWatch`, `ChequeAlerts`).
- Shared book: `src/mock/supplierSync.js` (`supBill`, `supPaid`, `supCredit`, `bookMatch`, `sharesBook`, `OUR_OUTLET`) called from `savePurchase`, `paySupplier` (store), `receivePO` (shared), `stk_recordPayment`, `stk_purchaseReturn`, `stk_decideClaim`, `stk_challanStep` (pharmacyStock); supplier-written collections → `sup_recordCollection` (status `pending` for o1) → `stk_answerSupplierCollection(colId, ok)`; UI `BookSync` in `Suppliers.jsx` (+ "টাকা নিশ্চিত করুন" badge on the list), supplier `Finance.jsx` match badge, credit notes in its ledger, pending/disputed badges. Demo pairing: pharmacy supplier 1 ↔ supplier portal (ME) outlet `o1`.
- Prototype gaps: `suppliers[].due` is a stored number changed by many actions with `Math.max(0, …)`; the ledger is rebuilt separately from documents; seed statements are not derived from ledger rows. Backend: one `supplier_ledger_entries` table both tenants read — no copying.


## যোগ / এডিট / ডিলিট (২০২৬-১১-২৫, কাস্টমারের মতো)
- **নতুন সাপ্লায়ার** (পেজের প্রধান বাটন) → ড্রয়ারে ছোট ফর্ম: নাম, মোবাইল, **ঠিকানা (ঐচ্ছিক)**, কোম্পানি, আগের হিসাব। সেভ হলে তার ড্রয়ার খোলে।
- **ঠিকানা কেন ঐচ্ছিক:** বেশিরভাগ দোকান SR-এর মাধ্যমে কেনে, ঠিকানা রোজ লাগে না। লাগে অ্যাপে-নেই সাপ্লায়ার / বাজারের দোকান থেকে মাল আনা বা ফেরত দিতে যাওয়ার সময়; মেয়াদের ফেরত চালানেও ছাপা হয়। কার্ডে আর ড্রয়ারে নামের নিচে দেখায়। কেনার পাতার "নতুন সাপ্লায়ার" ছোট বক্সে ঠিকানা নেই (দ্রুত কাজ)।
- **এডিট / ডিলিট:** সাপ্লায়ারের ড্রয়ারের নিচে পাশাপাশি। এডিট = একই ফর্ম ভরা। অ্যাপে যুক্ত সাপ্লায়ারের নাম আর নম্বর লক (তাঁদের নিজের অ্যাকাউন্ট থেকে আসে)। আগের হিসাব বদলালে এখনকার দেনা সেই পরিমাণ বদলায় (ভুল ঠিক করা, টাকা দেওয়া নয়) — ফর্মেই লেখা থাকে। ডিলিট = লিস্ট থেকে সরানো, দেনা / অগ্রিম থাকলে হয় না; কেনা ও টাকার হিসাব থাকে।
- **অনুমতি:** `pharmacy-suppliers-create` / `-edit` = ম্যানেজার, স্টোর, পারচেজ ম্যানেজার · `-opening` (আগের হিসাব) / `-delete` = ম্যানেজার। একসাথে বাছাই নেই (সাপ্লায়ার কালেভদ্রে বদলায়)।
- কোড: `Suppliers.jsx` (`SupplierForm`), `NewSupplierFields.jsx` (`supplierForm`, `locked/base/showOpening/noAddress`), `stk_updateSupplier` (mock/slices/pharmacyStock.js)। Backend: backend/changes-2026-11-25.md §৪।

- **কোম্পানি = Admin-এর এক লিস্ট থেকে (২০২৬-১১-২৫):** "কোন কোম্পানির ওষুধ দেন" ঘর এখন `ui/CompanyPick.jsx` — Admin → ওষুধের মাস্টারের কোম্পানি লিস্ট (`adm_manufacturers`, "ওষুধ যোগ"-এর সেই একই লিস্ট), একাধিক চিপ। নিজের দোকানের ওষুধের কোম্পানি আগে। ভুল বানান ("Opsonn") → চিপে "Opsonin?" এক চাপে ঠিক। একদম নতুন নাম এখনই কাজ করে + "(নতুন)" দাগ + Admin-এর রিভিউতে যায় (`adm_noteCompanyName`); Admin মিলিয়ে দিলে ওষুধ আর সাপ্লায়ার (দোকানের সাপ্লায়ার লিস্ট + সাপ্লায়ারের নিজের প্রোফাইল) দুই জায়গাতেই নাম বদলায়। এডিটে "আগে কিনেছেন" চিপ — এই সাপ্লায়ার থেকে কেনা ওষুধের কোম্পানি। কেন: স্টক কমলে নিজে অর্ডার, কেনার লিস্টে সাপ্লায়ার আন্দাজ, সাপ্লায়ার খুঁজুন / ফার্মেসি খুঁজুনের কোম্পানি ফিল্টার — সব হুবহু নাম মেলায়। সাপ্লায়ার পোর্টালের ক্যাটালগে "কোম্পানি যোগ"-ও এই লিস্ট থেকে।

- **ইনপুট (২০২৬-১১-২৫):** কোম্পানির ঘর এখন core-এর `MultiSelectDropdown`-এর মতো (প্রোটোটাইপ কপি `src/core/backend/components/input/MultiSelectDropdown.jsx`, একই props): বক্সে চিপ, খুললে খোঁজার ঘর + তালিকায় ✓, খোলা থাকে যতক্ষণ বাছছেন। নতুন যোগ শুধু `allowCreate` দিলে (ডিফল্ট বন্ধ) — তখন আগে `findSimilar` দেখায় "আগে থেকে আছে: Radiant — এটা নিন", তারপর "তবুও নতুন যোগ করুন"। একই হেল্পার অন্য জায়গায় নতুন-যোগ ছাড়াই চলবে (ফিল্টার, ট্যাগ…)।

## একটা সাপ্লায়ারের পুরো পাতা (২০২৬-১১-২৬) — `/pharmacy/suppliers/:id`
সাপ্লায়ার পোর্টালের "একটা ফার্মেসির পাতা"-র জোড়া (docs/supplier/pharmacies.md)। লিস্টের পাশের ছোট ড্রয়ার বাদ — কার্ড চাপলে এই পাতা। কোড: `portals/pharmacy/SupplierProfile.jsx`, হিস্ট্রি `supplierHistory.js`, ছাঁচ `ui/PartyProfile.jsx`; খাতা / টাকা / অফার / মাসের হিসাবের অংশগুলো আগের মতোই `Suppliers.jsx`-এ (export করা)।

**দোকানদার একটা সাপ্লায়ার নিয়ে যা জিজ্ঞেস করেন, সেই ক্রমে:**
1. **কত দেনা, আর নেওয়া যাবে কত?** → ওভারভিউর সংখ্যার কার্ড: মোট দেনা / অগ্রিম + সবচেয়ে পুরোনো বাকি বিল কত দিনের বনাম শর্ত + সীমার বার (দেনা + চলতি অর্ডার) · মোট কেনা (কয়টা বিল, কবে থেকে) · টাকা দিয়েছি (কত বার) · রিটার্ন ও ক্লেইম (উত্তর বাকি থাকলে সেটা, নইলে দেনা থেকে কত কমেছে) · শেষ কেনা (আজ SR আসলে সেটা)। প্রতিটা ঘর চাপলে তার ট্যাব।
2. **আজ কী করতে হবে?** → আগে নিশ্চিত করার কার্ড (MR-এর অর্ডার, সাপ্লায়ার লিখেছে "আপনি দিয়েছেন", MR-এর মাঠের খাতা) — তারপর "এখন যা করার": অর্ডারের কার্ডে উত্তর · মাল পথে (মাল বুঝে নিন) · অফ-অ্যাপ অর্ডার (মাল এলে কেনা তুলুন) · শর্ত পার হওয়া দেনা (টাকা দিন) · চেক ব্যাংকে যাবে / তারিখ পার · মাসের হিসাব এসেছে · দাবির উত্তর বাকি · আজ SR আসবেন (অর্ডার ঠিক করুন)। নিচে এই মাসে (কেনা · টাকা দিয়েছি · ফেরত / ক্রেডিট · বিল) আর "এর আনা মাল কত বিক্রি হলো →"। অ্যাপে না থাকলে দাওয়াতের বক্স। একদম নিচে এডিট / ডিলিট (আগের নিয়মেই)।
3. **অর্ডার** — অর্ডার পাতার (`orderRows`) একই সারি, শুধু এই সাপ্লায়ার: দরদাম চলছে / অর্ডার দেওয়া / মাল পথে / শেষ / বাতিল; চাপলে অর্ডার পাতায় সেই অর্ডার খোলা। সাইটের একই ফিল্টার + পাতা (২৫/৫০/১০০)।
4. **ওষুধ** — এর কাছ থেকে কী কী কিনি: কত, কয়টা বিল, শেষ কবে, শেষ দাম (আগের চেয়ে বাড়লে লাল ↑)। "আবার অর্ডার"।
5. **পেমেন্ট** — হিসাব (গত ৩০ দিন, খাতার মতো যোগ-বিয়োগ) · বাকি থাকা বিল (কত দিনের, শর্ত পার হলে লাল) + টাকা দিন · চেক · মাসের হিসাব মেলানো (মিলেছে / আপত্তি) · পুরো খাতা।
6. **রিটার্ন ও ক্লেইম** — ফেরত, মেয়াদের দাবি, ফেরত চালান; উত্তর হয়েছে কিনা। "নতুন ফেরত" / "মেয়াদের দাবি" → কেনার খাতার সেই ট্যাব।
7. **হিস্ট্রি** — অর্ডারের কার্ড, অর্ডার (দেওয়া / পাঠিয়েছে / বুঝে নেওয়া / বাতিল), কেনা, টাকা, চেক, ফেরত, দাবি — নতুনটা আগে, দিন ধরে, এক লাইন করে; চাপলে সেই ট্যাব। ফিল্টার: খুঁজুন · কী · কবে।
8. **ক্রেডিট ও অফার** — বাকির সীমা ও দিন, চলতি অফার, শেষ কেনা রেট (`P2DealsCredit`) · নিজের লেখা অফার (`Schemes`) · অ্যাপে যুক্ত হলে সুবিধা।

**মাথার ৪টা কাজ:** অর্ডার দিন (`/pharmacy/buy-list/new?sup=<id>`) · টাকা দিন (ড্রয়ার — দেনা আগে থেকে বসানো, চিপ পুরো / অর্ধেক / ১০,০০০ / ৫,০০০; ক্যাশ / ব্যাংক / বিকাশ / চেক; বেশি দিলে অগ্রিম) · কল · মেসেজ (অ্যাপে যুক্ত → ড্রয়ারে চ্যাট, মাথায় "পুরো পাতা" = `/pharmacy/messages?t=tc:<id>`) / WhatsApp (অ্যাপে নেই → সরাসরি WhatsApp)। ফোনে নামের নিচে ৪টা টাইল।

**খুঁজে পাওয়া:** সাপ্লায়ারের লিস্ট (কার্ড, "সবচেয়ে বেশি দেনা", "আজ SR আসবেন"), নতুন সাপ্লায়ার সেভ, উপরের খোঁজা, কেনার খাতা "টাকা দিন" (→ পেমেন্ট ট্যাব), ওষুধের ড্রয়ারের সাপ্লায়ার, হোমের SR কার্ডের দেনা, দিনের হিসাবের সাপ্লায়ারের বাটন। পুরোনো `/pharmacy/suppliers?open=<id>` নিজে এই পাতায় যায়।

**নতুন হিসাব নেই:** দেনা = `suppliers[].due`, খাতা = `useLedger`, বাকি বিল = কেনার খাতার নিয়ম (মোট − দেওয়া), সীমা = `stk_supplierTerms`, অর্ডার = `orderRows`, SR = `srToday`, চেক = `chequesToWatch`।

> **পুরো খাতা ও লিস্ট (২০২৬-১১-২৭):** পেমেন্ট → পুরো খাতা এখন সাইটের তালিকা-নিয়মে (`Suppliers.jsx` `Ledger`): শুরুর দেনা (খাতার আগের) → প্রতিটা কেনা (+) / টাকা দেওয়া, ফেরত, ক্রেডিট (−), প্রতি লাইনে চলতি দেনা, শেষটা = এখনকার দেনা; ফিল্টার (খুঁজুন · কী · কবে), ৫০/১০০/২০০ পাতা, ফোনে কার্ড; লাইন চাপলে বিস্তারিত (কেনার ওষুধের লাইন, টাকা কীভাবে, ফেরতের কারণ) + "কেনার খাতায় খুলুন — ভুল হলে সেখানে ভুল — বাতিল"। **ওষুধ** (ফিল্টার: দাম বেড়েছে / কমেছে, কোম্পানি; চাপলে প্রতিবার কত দামে কেনা) আর **রিটার্ন ও ক্লেইম** (অবস্থা · ধরন; চাপলে বিস্তারিত) একই নিয়মে। এখনো নেই: ভুল টাকা দেওয়া ঠিক করা এই পাতা থেকে।

> **ভুল টাকা দেওয়া ঠিক করা (২০২৬-১১-২৭):** পুরো খাতার "টাকা দেওয়া" লাইন → ভুল — ঠিক করুন (`fix_supplierPayment`, corrections.js): ঠিক অঙ্ক + কারণ বা পুরো বাতিল; দেনা আর অ্যাকাউন্ট পার্থক্যে নড়ে, রেকর্ড থাকে (fixes / voided), হিস্ট্রি + অডিট; বন্ধ মাসে নয়; `void` অনুমতি। অ্যাপে যুক্ত সাপ্লায়ার: তাদের খাতার জোড়া লাইন (sup_collections, fromPharmacy, একই ref) একই ঠিক হয়।

## তিন ধাপ (২০২৬-১১-২৭)

কার্ডের নিচে মূল বাটন (দেনা শর্ত পার → "টাকা দিন", না হলে "অর্ডার দিন") + কল · কার্ড চাপলে "এক নজরে" ড্রয়ার (`SupplierPeek.jsx`, host pharmacy shell-এ, সংকেত `supplierPeekEvents.js`) · পুরো পাতা। ড্রয়ার আর পাতা একই হিসাব `supplierBook.js`; টাকা দেওয়ার ফর্ম `SupplierPayForm.jsx`। ড্রয়ার: ৪ কাজ · ৪ সংখ্যা · ≤৩ এখন যা করার · কম আছে — এর কাছ থেকে কিনি · শেষ ৫টা লেনদেন।

> **টাকা দিন — একই নকশা (২০২৬-১১-২৭):** দেনা আগে থেকে, চিপ পুরো · গোল অঙ্ক, "কোথা থেকে দিলেন" = দোকানের অ্যাকাউন্টের বোতাম + চেক, "এর পরে দেনা", বাটনে অঙ্ক। নাম চাপলে ড্রয়ার: কেনার খাতা, হিসাব → বাকি (SupplierLink, PartyLink.jsx)।
