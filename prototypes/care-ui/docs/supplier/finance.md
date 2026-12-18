# হিসাব / Sales & finance (invoices, collections, receivables, ledger, statements)
**Portal:** Supplier · **Menu:** হিসাব → ইনভয়েস · টাকা আদায় · ফার্মেসির বাকি · খাতা · স্টেটমেন্ট · **Routes:** `/supplier/finance?tab=invoices|collections|receivables|ledger|statements` · **Who:** owner, office/finance; MR records collections in the field · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
"বিক্রি, টাকা আদায় আর কোন দোকানে কত বাকি": supplier invoices to pharmacies, collections (cash by MR, bank, bKash), receivables per shop with age, a running ledger (dr = বাকি বাড়ল, cr = আদায়, balance), and **monthly statements shared with connected pharmacies** (opening, purchases, payments, returns, closing) which the pharmacy confirms or disputes.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab ফার্মেসির বাকি | দোকান, বাকি, কতদিন (age), কাজ | "মনে করিয়ে দিন" (SMS), "টাকা নিন" (FormPopover amount + method নগদ/bKash/ব্যাংক) |
| Tab ইনভয়েস | ইনভয়েস, তারিখ, মোট, পেইড, অবস্থা | drawer |
| Tab টাকা আদায় | দোকান, টাকা, মাধ্যম, কে নিয়েছে | add |
| Tab খাতা | per pharmacy: date, text, dr, cr, balance | export |
| Tab স্টেটমেন্ট | ST-1-09: opening 20,000 · purchases 85,000 · payments 70,000 · returns 5,000 · closing 30,000 · pharmacy status pending/confirmed/disputed | "পাঠান" (send to pharmacy) |

## 3. User flows
1. MR Sohel collects ৳4,000 cash at Shifa → "টাকা নিন" → `sup_recordCollection(outletId, 4000, 'Cash', by)` → outstanding −4,000 → toast "ফার্মেসি connected হলে confirm করবে" → pharmacy gets "সাপ্লায়ার ৳4,000 জমা লিখেছে — ঠিক আছে?" → confirm → pharmacy supplier due −4,000 (`stk_recordPayment` dir out).
2. Month end → statement generated → "স্টেটমেন্ট পাঠানো — ফার্মেসি দেখে নিশ্চিত বা আপত্তি করবে" → Shifa confirms (`stk_answerStatement`) or disputes with note → support/Rahman resolves.
3. Reminder SMS to a shop with 30+ days বাকি.

## 4. Business rules
- Outstanding changes only through: invoice (+), collection (−), credit note (−), opening balance (+, unclaimed only).
- Collections recorded by the supplier for a connected pharmacy are **pending confirmation** by the pharmacy before they hit the pharmacy's books; on the supplier side they count immediately (show "অপেক্ষায়" badge).
- Statement = per month per connected pharmacy; both sides read the same numbers; pharmacy status pending → confirmed | disputed (+ note).
- Aging buckets 0–30 / 31–60 / 60+.
- Never mixed with any other ledger (doctor/patient).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_invoices` | id, supplier_org_id, link_id, po_id, amount, paid, at, due_on, status | |
| `supplier_collections` (= `sup_collections`) | id (COL-…), supplier_org_id, link_id, amount, method, by_member_id, at, pharmacy_confirmed_at, status (pending/confirmed/disputed) | |
| `trade_ledger_entries` | id, supplier_org_id, pharmacy_org_id/link_id, at, kind (invoice/collection/credit_note/opening/adjust), ref, dr, cr, balance_after | two-sided source of statements |
| `trade_statements` (= `statements`) | id, supplier_org_id, pharmacy_org_id, month, opening, purchases, payments, returns, closing, sent_at, pharmacy_status, pharmacy_note | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/supplier/receivables` | — | rows + age | office/owner (MR: territory) |
| POST | `/api/v1/supplier/collections` | `{ link_id, amount, method }` | collection | supplier user (`sup_recordCollection`) |
| GET | `/api/v1/supplier/invoices` / `/collections` / `/ledger?link=` | — | lists | office/owner |
| POST | `/api/v1/supplier/pharmacies/{id}/remind-due` | — | 204 | supplier user |
| GET | `/api/v1/supplier/statements?month=` | — | rows | office/owner |
| POST | `/api/v1/supplier/statements/{id}/send` | — | sent | office/owner (`bizUpdate statements`) |
| POST | `/api/v1/pharmacy/supplier-statements/{id}/answer` | `{ status: confirmed\|disputed, note }` | statement | PURCHASE/accountant (`stk_answerStatement`) |
| POST | `/api/v1/pharmacy/supplier-collections/{id}/confirm` | `{ ok }` | collection | PURCHASE/accountant |

## 7. Backend responsibilities (not visible on screen)
- `TradeLedgerService::post()` writes ledger entry + updates link outstanding in one transaction (row lock on link).
- `MonthlyStatementJob` (1st of month 02:00) builds statements for connected pairs; notify both.
- `SupplierDueReminderJob` optional weekly digest of 30+ day dues to the supplier owner.
- Audit: collections, statement send/answer, disputes.

## 8. Integrations with other modules
Pharmacy suppliers (payments, due, statements), pharmacy finance (supplier payable), orders (invoices), returns (credit notes), team (collector).

## 9. Edge cases
- Pharmacy disputes a collection → supplier outstanding restored? (keeps pending dispute; open).
- Unclaimed pharmacy → ledger one-sided until connection.

## 10. Open questions
- bKash merchant integration for direct pharmacy → supplier payments.
- Dispute resolution owner (platform support or parties only).

## 11. Prototype reference
`src/portals/supplier/Finance.jsx`, `business.js` (`sup_invoices`, `sup_collections`, `sup_recordCollection`), `trade.js` (`statements`, `supplierOutletBook.outstanding`), `pharmacyStock.js` (`stk_answerStatement`, `stk_statementResults`, `stk_recordPayment`).

## আপডেট ২০২৬-১১-১৫: টাকা আদায়ে তৈরি টাকার বোতাম

- **কোথায়:** হিসাব → টাকা আদায় লিখুন, আর হোম → "আজ কোথায় টাকা তুলবেন" → "টাকা নিন"।
- **বোতামগুলো** (`AmountChips`):
  - "পুরো বাকি"
  - "মেয়াদ পার অংশ": দোকানের বাকির দিন পার হয়ে যাওয়া টাকা। পুরোনো ইনভয়েস আগে শোধ ধরে হিসাব হয় (`overdueOf`, util)। শুধু তখন দেখায় যখন এটা পুরো বাকির চেয়ে কম।
  - "অর্ধেক"
- **ফলে:** কালেক্টরকে প্রায় কখনো টাকার অঙ্ক টাইপ করতে হয় না।

## কেনা-বেচার হিসাব (২০২৬-১১-২৬) — `/supplier/trade-book`
মালিকের প্রশ্ন: "কোন ওষুধ কত বিক্রি / কেনা / ফেরত / বাতিল, কার কাছে, কবে, লাভ কত; কোন কোম্পানি; কোন স্টাফ কী করল" — ২০টা রিপোর্ট নয়, এক পাতা।

- **খুঁজে পাওয়া:** মেনু → **রিপোর্ট** → "কেনা-বেচার হিসাব" (ফোনে "আরও" → রিপোর্ট) · হোমের "আজ বিক্রি"-র নিচে "কী কী বিক্রি →" (আজকের) · লাভ-খরচ-এর উপরে "কোন ওষুধ / কোম্পানি / দোকানে কত লাভ? →" (সেই মাস)। শুধু মালিক / অফিস (হিসাব দেখার অনুমতি)।
- **পাতায় তিনটা বাছাই, উপর থেকে নিচে:** কবে (আজ · ৭ দিন · এই মাস · গত মাস · ৩ মাস) → কী ধরে (ওষুধ · কোম্পানি · দোকান · স্টাফ, বড় বোতাম) → সারিতে চাপ = তারিখ ধরে কী হয়েছে (বিক্রি / ফেরত / কেনা / বাতিল / কম গেছে / আদায়, চিপে ভাগ করা)।
- **সংখ্যা:** উপরে বিক্রি · লাভ · কোম্পানি থেকে কেনা (স্টাফ ভিউতে আদায়) · ফেরত + বাতিল / কম। ফোনে "৳৬.১ / লাখ" ছোট করে, ল্যাপটপে পুরো সংখ্যা। কলাম: বিক্রি · কত (বক্স / বিল) · কেনা · ফেরত · বাতিল / কম · লাভ · গুদামে আছে; স্টাফে: অর্ডার নিয়েছেন · বিল · আদায় · বাতিল / কম · শেষ বিক্রি।
- পুরোনো বিলে কেনা দাম না থাকলে "আনুমানিক" (সাধারণ লাভের হার) — এক লাইনে বলা থাকে।
- প্রিন্ট আর Excel (যা ফিল্টারে আছে), ভেতরের তালিকারও প্রিন্ট।
- নমুনা: আগের বিলগুলোতে ওষুধের লাইন আর কে অর্ডার নিয়েছিল বসানো (যোগফল বিলের সমান — বাকি / খাতা বদলায়নি), store KEY v111।
- **ঠিক করা:** `TradeBook.jsx` আর `tradeBook.js` Windows-এ একই নাম ধরে পাতা খুলত না → হিসাবের ফাইল `tradeBookCalc.js`।
- **সারিতে চাপলে দুই ধাপ (মালিক: "100+ osud hole problem, ak osud bar bar asbe na"):** কোম্পানি / দোকান / স্টাফ খুললে আগে **প্রতি ওষুধ (বা দোকান) একটাই লাইন** — মোট বিক্রি, কত বক্স, কয়টা বিল, কেনা, ফেরত, বাতিল / কম, শেষ কবে; বড়টা আগে। ৮টার বেশি হলে খোঁজার ঘর, ২০টা করে "আরও"। লাইনে চাপলে সেটার তারিখ ধরে তালিকা, উপরে "← সব ওষুধ"। ওষুধ খুললে একইভাবে দোকান ধরে। "তারিখ ধরে সব →" দিয়ে আগের মতো পুরো তারিখের তালিকা। প্রিন্ট যে ধাপে আছেন সেটার। যাচাই: Square → ৫টা ওষুধ (Seclo ১৭৫ বক্স · ৬টা বিল …) → Seclo → ৬টা তারিখ; Napa → ৪টা দোকান। ১০০+ লাইনের "আরও" ডেমোতে দেখা যায়নি (নমুনায় ১০টার কম ওষুধ)।
- **মেনু (মালিক: "report under naki account under"):** ফার্মেসির মতোই — "হিসাব" = টাকার কাজ (বাকি, আদায়, ইনভয়েস, স্টেটমেন্ট, খাতা); নতুন "রিপোর্ট" = পেছনে তাকানো (কেনা-বেচার হিসাব, লাভ-খরচ)। দুইটা লাইন, তৃতীয় রিপোর্ট পাতা নয়। **ফিল্টার:** চওড়া ধূসর সুইচ আর "আরও"-ওয়ালা চিপের বদলে এক ছোট কার্ডে দুই সারি — "কবে" আর "কী ধরে", সব বাছাই দেখা যায় (ফোনে দ্বিতীয় লাইনে নামে, পাশে টানতে হয় না)। **টেবিল:** কলাম আর ১২০ px-এ আটকানো নয় — কার্ড ভরে, শেষ কলাম "গুদামে আছে" কাটে না।

> **টাকা নিন — একই নকশা (২০২৬-১১-২৭):** CollectForm / PayFields — পুরো বাকি আগে থেকে, চিপ পুরো · মেয়াদ পার অংশ · গোল অঙ্ক (অর্ধেক নয়), ক্যাশ · বিকাশ · নগদ · রকেট · চেক বোতাম, "এর পরে বাকি", বাটনে অঙ্ক। ফার্মেসির কাস্টমার "টাকা নিন" আর "টাকা দিন"-এর সাথে এক রকম।
