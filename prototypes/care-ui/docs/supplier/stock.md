# গুদামের স্টক / Warehouse stock (+ অর্ডার বই, মেমো, MR-এর টাকা জমা)
**Portal:** Supplier · **Menu:** গুদামের স্টক · **Routes:** `/supplier/stock` (`?tab=low|soon`) · **Who:** owner, office, store; MR read-only (stock shown while taking orders) · **Plan/add-on:** free · **MVP phase:** 2

## 1. What it does
Replaces the distributor's three paper books:
- **স্টক রেজিস্টার** → what is in the godown per medicine and batch (expiry), low stock, expiring in 90 days, stock value at cost. "মাল তুলুন" records goods from the company depot (company, depot invoice no, lines: medicine, qty in boxes, rate, batch, expiry). "ঠিক করুন" on a batch: ভাঙা / নষ্ট · মেয়াদ শেষ · গুনে কম · গুনে বেশি + qty. Nobody writes stock-out: dispatch and memos take stock out by themselves, the batch whose expiry comes first goes first (FEFO), and the pharmacy receives that same batch + expiry.
- **অর্ডার বই / মেমো বই** → "অর্ডার নিন" (Dashboard and Orders header, MR's phone): shop, who took it, tap medicines from the catalog (stock + rate shown, "স্টকে কম" warning), credit room of the shop.
  - Shop **on the app** (✓) → order goes to the shop's app as "proposed"; the pharmacy taps **ঠিক আছে** (or বাতিল) → normal order → dispatch → pharmacy receives → invoice in both books.
  - Shop **not on the app** → **এখনই দিলাম (মেমো)**: stock out + invoice + due + optional cash taken + SMS memo to the shop ("মোট / দিলেন / বাকি / মোট বাকি" + link to see the account in the app) — or **পরে পাঠাব**: stays in Orders; "মেমো দিয়ে পাঠান" there does the same at dispatch.
  - Every off-app screen offers **"অ্যাপে আসতে আমন্ত্রণ পাঠান"** — "তখন অর্ডার, মেমো আর বাকি দুই পক্ষে নিজে থেকে মিলবে".
- **MR-এর টাকা জমার খাতা** → Dashboard "আজকের হিসাব → রাতে টাকা জমা": per person, cash they collected today (from the collections they wrote) minus what they handed in; **জমা নিন ৳…** prefilled; a different amount needs a reason (খরচ করেছে · কাল দেবে · হিসাবে ভুল); what is still out stays on tomorrow's list. Dashboard task "রাতে MR-এর টাকা জমা নিন".

## 4. Business rules
- Stock in base units per batch (`sup_stock`), cost per base = depot rate ÷ pack size. Only non-expired batches are sellable.
- Dispatch / memo: FEFO, the batch typed in the dispatch form is taken first; if stock is short, only what exists goes (line keeps `short`), shown in red before sending.
- Low stock = less than 5 top packs (setting later); "৯০ দিনে মেয়াদ শেষ" flagged in red on the batch row.
- MR order to an app shop never becomes an order without the shop's tap (no surprise deliveries); off-app shops get the memo SMS as proof instead.
- Cash to hand in counts only `Cash` collections written today by field people (not Office, not money the pharmacy paid through the app, not disputed ones).

## 6. API (proposed)
| Method | Path | Request | Response |
|---|---|---|---|
| GET | `/api/v1/supplier/stock` | `filter` low/soon | medicines + batches |
| POST | `/api/v1/supplier/stock/in` | `company`, `ref`, `lines[]` | buy + batches (`sup_stockIn`) |
| POST | `/api/v1/supplier/stock/{batch}/adjust` | `delta`, `reason` | batch (`sup_adjustStock`) |
| POST | `/api/v1/supplier/orders` | `outlet_id`, `lines[]`, `taken_by`, `deliver_now`, `paid`, `method` | PO (proposed / ordered / memo) (`sup_takeOrder`) |
| POST | `/api/v1/supplier/orders/{id}/memo` | `lines[]`, `paid` | invoice + SMS (`sup_deliverOffApp`) |
| POST | `/api/v1/pharmacy/supplier-orders/{id}/answer` | `ok` | PO (`pc_answerMrOrder`) |
| POST | `/api/v1/supplier/handovers` | `by`, `expected`, `amount`, `note` | row (`sup_handover`) |

## মাল তুলুন — নতুন করে (২০২৬-১১-২৬, মালিক: "user friendly kore koro")
ডিপোর চালান যেভাবে কাগজে পড়া হয়, সেভাবেই। কোড: `portals/supplier/StockIn.jsx` (Stock.jsx থেকে আলাদা ফাইল)।

- **আগে যা ভুল ছিল:** মেয়াদ নিজে থেকে "আজ + ১৮ মাস" বসে থাকত (ভুল মেয়াদ গুদামে → দোকানের মেমোতে); দাম ছাড়াই "গুদামে তুলুন · ৳০" সেভ হতো (কোম্পানির পাওনা ৳০, লাভ ভুল); প্রতি লাইনে সব ওষুধের লম্বা ড্রপডাউন; পুরো তারিখের মেয়াদ (বক্সে থাকে MM/YY); স্কিমের ফ্রি মাল লেখার জায়গা নেই; "কম — কোম্পানিতে অর্ডার দিন" শুধু লেখা, চাপার কিছু নেই।
- **এখন:** কোম্পানি + চালান নম্বর (ঐচ্ছিক) → হলুদ বাক্সে "এই কোম্পানির Nটা ওষুধ কম আছে" (চিপে এক চাপে, বা "সব বসান") → খোঁজার ঘর (⏎ = প্রথমটা যোগ) → প্রতি ওষুধ এক কার্ড: কত বক্স (−/+) · "ফ্রি আছে?" (চাপলে ঘর) · দাম / বক্স (গতবারের দাম বসানো, নিচে "গতবারের দাম") · ব্যাচ · মেয়াদ MM/YY (ফার্মেসির মাল কেনার একই ঘর `MonthYearPick`, টাইপ বা বাছাই, **কখনো নিজে বসে না**) → মোট · কোম্পানিকে কত দিলেন (পুরো / অর্ধেক / এখন না) · কীভাবে (ব্যাংক / নগদ / bKash)।
- ঘর বাকি থাকলে বোতামে লেখা "Nটা লাইনে ঘর বাকি"; চাপলে সেই লাইন লাল আর নিচে "বাকি: ব্যাচ, মেয়াদ" — সেভ হয় না।
- ফ্রি দিলে কার্ডে "গুদামে উঠবে ১১ বক্স · আসল খরচ ৳৮৫.৪৫/বক্স"। মেয়াদ ৬ মাসের কম হলে হলুদ "দোকান নিতে চাইবে না; ডিপোকে এখনই বলুন"।
- স্টক পেজে কম থাকা ওষুধের কার্ডে "কম — মাল এলে তুলুন" বাটন → ফর্ম সেই কোম্পানি আর ওষুধসহ খোলে।
- `expMask` / `expIso` এখন `ui/MonthYearPick.jsx`-এ (ফার্মেসির Purchase-ও সেখান থেকে নেয়)।

**যাচাই (২৬ নভেম্বর):** খালি ঘরে সেভ → দুই লাইন লাল, সেভ হয়নি। Napa ১০ বক্স + ১ ফ্রি, ৳৯৪ (গতবারের), NP2711, 04/28; Azithrocin ৮ বক্স (কম আছে থেকে), ৳৪০৮.৪৮, AZ2711, 03/27 → হলুদ "মেয়াদ মাত্র ৪ মাস"। সেভে: Napa ব্যাচ ১১০০ ট্যাবলেট, খরচ ৳০.৮৫৫/ট্যাবলেট (= ৳৮৫.৪৫/বক্স), মেয়াদ ২০২৮-০৪-৩০; কোম্পানির বিল ৳৪,২০৭.৮৪ (ফ্রি বাদে)। ফোনে "কম — মাল এলে তুলুন" (Zimax) → Square, Zimax ৬ বক্স, দাম বসানো, ব্যাচ / মেয়াদ খালি। Console পরিষ্কার, ডেমো রিসেট।

## 7. Backend
`SupplierStockLedger` (lock batches, FEFO, movements `stock_in/dispatch/memo/adjust`), memo SMS via the SMS queue (supplier's SMS credit), invite link token per outlet, handover rows audited; nightly "cash still out" line in the owner's summary.

## 11. Prototype reference
`src/mock/slices/supplierTrade.js` (`pickFromStock`, `supStockOf`, `isLowStock`, `takeStock`, `memoSms`, actions `sup_stockIn`, `sup_takeOrder`, `sup_deliverOffApp`, `pc_answerMrOrder`, `sup_handover`, `sup_adjustStock`; seeds `sup_stock`, `sup_stockMoves`, `sup_buys`, `sup_handovers`, `sup_smsOut`), `shared.js dispatchPO` (stock out for supplier 1), `portals/supplier/Stock.jsx`, `TakeOrder.jsx`, `Orders.jsx` (FEFO prefill, memo dispatch, badges), `Dashboard.jsx` (`cashToHandIn`, `Handover`, tasks stock / handin), pharmacy `PurchaseOrders.jsx MrOrders` + Dashboard task "সাপ্লায়ারের অর্ডার / আদায় নিশ্চিত করুন".
