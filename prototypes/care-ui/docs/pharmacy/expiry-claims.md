# মেয়াদ শেষের দাবি ও ফেরত চালান / Expiry Claims & Return Challans
**Portal:** Pharmacy · **Menu:** কেনা → মেয়াদ ক্লেইম · **Routes:** `/pharmacy/expiry-claims` (`?tab=eligible|submitted|done|challan`) · **Who:** MGMT, store, purchase_manager (`PURCHASE`); value columns need `view_cost` · **Plan/add-on:** Pro (plan feature "Stock Count, Expiry Claim") · **MVP phase:** 2

## 1. What it does
Expired or near-expiry batches (within `expiry_alert_days`, default 90) and broken/held stock (বিক্রি বন্ধ) go back to the company or distributor for credit. Two documents exist: a single-batch **expiry claim** (CLM) and a multi-line **ফেরত চালান** (return challan, CHL) for one supplier, valued on MRP, purchase rate or landing cost. Stock leaves the shelf when the claim/challan is created. The supplier then accepts (credit note → supplier বাকি falls) or rejects (মেয়াদ শেষের লোকসান). The challan prints with the drug-licence header for the MR/distributor.

### One flow (2026-11-14) — replaces the two documents above for new work
Tabs: **১ · ফেরত দেওয়ার মাল** → **২ · চালান / দাবি** → **৩ · ফয়সালা** (`?tab=submitted` still opens tab ২).
1. Tab ১ lists **বিক্রি বন্ধ — কোয়ারেন্টাইনে** (expired batches go there by themselves on expiry day via AutoRunner `stk_autoQuarantineExpired`, plus damaged returns) and **মেয়াদ কাছাকাছি — এখনো তাকে** (≤ alert days, recalled excluded). Each has **ফেরত দিন**.
2. "ফেরত দিন" (or **নতুন ফেরত চালান** in the header) opens the challan builder with that item already ticked and its supplier chosen; tick more of the same supplier, pick MRP / কেনা দাম / + খরচ → **চালান বানান** → print opens (MR signs). Stock / quarantine rows leave now (status `supplier`).
3. The challan IS the claim — no separate "দাবি" step: **ফলাফল লিখুন** → credit amount (supplier বাকি falls, credit note) or **বাতিল করেছে** (expiry loss). Status label "মাল দেওয়া — উত্তরের অপেক্ষায়".
- The one-batch claim (`stk_createClaim`, CLM) is no longer created; existing CLM rows show under "আগের দাবি" and can still be decided. Backend: one `return_challans` table (+ lines), claim = challan status.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Stats | ঝুঁকিতে থাকা স্টকের দাম · উত্তরের অপেক্ষায় · ক্রেডিট পাওয়া · বাতিল (লোকসান) | — |
| Tab দাবি করা যাবে | batch cards (company, batch, qty, days badge, value) | দাবি করুন |
| Claim Modal | batch, qty (≤ batch), supplier (preferred for company), note | জমা দিন |
| Tab জমা দেওয়া / ফয়সালা হয়েছে | claims with status | decision Popover: credit amount → মেনে নিন / বাতিল (confirmAsk) |
| Tab ফেরত চালান | challans sent/claimed/credited/rejected | নতুন চালান · প্রিন্ট · ধাপ বদলান |
| Challan builder Modal | supplier groups; candidate lines (near-expiry/expired batches + held quarantine), qty per line, basis (MRP / Purchase rate / Landing cost + %), total | চালান তৈরি |
| Print view | `PrintHeader` (name, address, drug licence) + lines | প্রিন্ট |

## 3. User flows
1. **Single claim**: Napa Extra NX2301 expired → দাবি করুন → 40 Tablet → Rahman Medicine → submit → CLM-… `submitted`, stock −40 (movement `expiry_claim`) → later Rahman accepts ৳৮৪ credit → supplier due −৳৮৪, ledger row "Expiry credit note".
2. **Monthly challan** (MR visit): নতুন চালান → Karim Enterprise group → pick Monas MN2310 (22 days) 18 Tablet + held QR row → basis Purchase rate → total → create CHL-… `sent`, stock leaves → print → MR signs → mark `claimed` → credit note arrives → `credited` ৳… → supplier due falls.
3. **Rejected**: company refuses → "বাতিল ধরবেন?" → loss posted to P&L "মেয়াদ শেষের লোকসান"; stock already gone; optionally a destruction register entry.

## 4. Business rules
- Eligible: batch `qty_base > 0` and `days_to_expiry ≤ expiry_alert_days` (incl. expired), or quarantine rows `status = held`.
- Qty ≤ available on the batch / quarantine row; integer base units.
- Creating a claim/challan line removes stock (movement `expiry_claim` / `return_challan`); quarantine-sourced lines don't move stock again (already out) — they change the quarantine row to `supplier` + `challan_id`.
- Valuation per base unit: `mrp` = batch MRP; `cost` = batch cost; `landing` = batch cost × (1 + landing %). Line value = qty × rate (2 decimals). Default basis = purchase rate (what the supplier credits).
- Supplier per line: preferred supplier for the medicine's company → any supplier carrying the company; one challan = one supplier.
- Lifecycle — claim: `submitted → accepted | rejected`; challan: `sent → claimed → credited | rejected`. Credit amount may differ from claimed value (partial credit); the difference is a loss.
- Accepted credit creates a **supplier ledger credit entry** (not a cash payment); supplier due is derived from the ledger (see suppliers.md) — it may go negative (supplier owes us), never clamped.
- Glossary: মেনে নিন (accept), বাতিল (reject), চালান kept, মেয়াদ শেষ (never মেয়াদোত্তীর্ণ).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `expiry_claims` | `id`, `pharmacy_id`, `outlet_id`, `number` (CLM-7), `supplier_id`, `pharmacy_medicine_id`, `batch_id`, `batch_no`, `expiry_date`, `qty_base`, `value`, `status` (submitted/accepted/rejected), `credit_amount`, `note`, `decided_at`, `decided_by` | tenant scope |
| `return_challans` | `id`, `pharmacy_id`, `outlet_id`, `number` (CHL-5), `supplier_id`, `basis` (mrp/cost/landing), `landing_pct`, `total`, `status` (sent/claimed/credited/rejected), `credit_amount`, `note`, `claimed_at`, `decided_at` | |
| `return_challan_lines` | `return_challan_id`, `pharmacy_medicine_id`, `batch_id` null, `quarantine_item_id` null, `batch_no`, `expiry_date`, `qty_base`, `kind` (expired/near_expiry/breakage), `rate_per_base`, `value` | |
| `supplier_ledger_entries` | `kind = expiry_credit` rows with `ref_type` claim/challan | see suppliers.md |
| `loss_entries` | `pharmacy_id`, `kind` (expiry_loss), `ref_type`, `ref_id`, `amount`, `at` | feeds P&L |
| `destruction_register` | optional link | see stock.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/expiry-claims/eligible` | `outlet_id` | batches + held quarantine with value | `claims.view` |
| GET | `/api/v1/pharmacy/expiry-claims` | `status` | `ExpiryClaimResource[]` | `claims.view` |
| POST | `/api/v1/pharmacy/expiry-claims` | `batch_id`, `qty_base`, `supplier_id`, `note` | `ExpiryClaimResource` | `claims.create` — `stk_createClaim` |
| POST | `/api/v1/pharmacy/expiry-claims/{id}/decide` | `status` accepted/rejected, `credit_amount?` | `ExpiryClaimResource` | `claims.decide` (PURCHASE mgmt) — `stk_decideClaim` |
| GET | `/api/v1/pharmacy/return-challans` | `status`, `supplier_id` | list | `claims.view` |
| POST | `/api/v1/pharmacy/return-challans/candidates` | `supplier_id?` | grouped candidates | `claims.create` |
| POST | `/api/v1/pharmacy/return-challans` | `supplier_id`, `basis`, `landing_pct`, `lines[{batch_id|quarantine_item_id, qty_base, kind}]`, `note` | `ReturnChallanResource` | `claims.create` — `stk_createChallan` |
| POST | `/api/v1/pharmacy/return-challans/{id}/step` | `status` claimed/credited/rejected, `credit_amount?` | `ReturnChallanResource` | `claims.decide` — `stk_challanStep` |
| GET | `/api/v1/pharmacy/return-challans/{id}/pdf` | — | PDF | `claims.view` |

## 7. Backend responsibilities (not visible on screen)
- `ExpiryClaimService` / `ReturnChallanService`: server computes rates from batch data (client rate ignored), line values, totals; one transaction with batch locks (`StockLedger::outBatch`) + quarantine row updates.
- Decision: accepted/credited → `SupplierLedger::credit(supplier, amount, ref)`; shortfall (value − credit) and rejected → `loss_entries`.
- Connected suppliers (platform) receive the challan/claim in their portal (`supplier_claims` inbox) and can decide there; the pharmacy decision is used for local suppliers.
- Scheduler: `claims:expiry-candidates` daily 08:00 (with stock expiry alerts) → "Nটি ব্যাচ দাবি করা যাবে — ৳…"; `claims:pending-reminder` weekly — submitted/sent > 30 days without decision → owner reminder.
- Events: `ExpiryClaimSubmitted`, `ReturnChallanCreated` → supplier notification (connected) / SMS to MR (local, optional); `SupplierCreditReceived` → finance + supplier ledger.
- Audit: create, step changes, credit amount vs value.
- PDF generated with Bangla font (same print style as receipts).

## 8. Integrations with other modules
- Stock (eligible batches, quarantine), Suppliers (ledger credit, statements), Profit & Loss (expiry loss), DGDA registers (expiry/destruction register), Supplier portal (claims inbox), Purchase returns (separate flow for wrong/damaged/excess goods at any time).

## 9. Edge cases
- Batch sold partly after the claim draft was opened → create uses current qty; error if insufficient.
- Supplier changed / connected later → claim stays with the original supplier.
- Credit larger than value (company scheme) → allowed with note; the extra is "other income".
- Claim for a batch received from transfer/P2P (no supplier) → supplier picked by company.

## 10. Open questions
- Keep both CLM (single) and CHL (multi-line) or merge into one challan document with 1..n lines? (Prototype has both; they overlap.)
- Default valuation basis per supplier (some credit at MRP − %)?
- Auto-create a destruction entry for rejected expired goods?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/ExpiryClaims.jsx` (eligible list, challan builder, print, decision Popover); `PrintHeader` in `P2_shared.jsx`.
- Actions: `stk_createClaim`, `stk_decideClaim`, `stk_createChallan`, `stk_challanStep` (pharmacyStock).
- State: `stk_claims` (CLM-7 accepted ৳192, CLM-8 submitted), `stk_challans` (CHL-5 credited ৳120), `sales_quarantine`, `CHALLAN_BASIS`, `stk_settings.inventory.expiryAlertDays`.
- Prototype gaps: supplier due is a stored number decremented with `Math.max(0, …)`; rejected claims leave no destruction/loss link; expired batches stay in `batches` (not auto-quarantined).

## লোকসানের হিসাব কার্ড (2026-11-15)
Top of the page, replaces the 4 loose numbers (ফেরত দেওয়ার মালের দাম / উত্তরের অপেক্ষায় / ক্রেডিট পাওয়া / বাতিল). `ExpiryLossCard.jsx` + `expiryLoss.js` (`lossSummary`, `lossRange`).
- Period chips: এই মাস · ৩ মাস · এই বছর. Cohort rule: an item counts in the period it went bad (challan / claim / quarantine / destruction date); its current outcome picks the bucket.
- Total "নষ্ট / মেয়াদ শেষ / ফেরত দেওয়া মাল" + one colored bar split into: **কোম্পানি ফেরত দিয়েছে** (credit) · **উত্তরের অপেক্ষায়** (sent / claimed / submitted) · **এখনো দোকানে — ফেরত দিন** (quarantine held) · **আসল লোকসান** with the reason line (কোম্পানি নেয়নি · কম ফেরত দিয়েছে · ধ্বংস · ফেলে দেওয়া). Each line opens its step tab (৩ / ২ / ১ / ৩). "যেগুলোর ফয়সালা হয়েছে, তার X% টাকা ফেরত এসেছে" (green ≥ 70%).
- Amber hint: near-expiry still on the shelf "আরও ৳X — এখনই ফেরত দিলে বা আগে বিক্রি করলে লোকসান হয় না" → step ১.
- Folded "কোম্পানি আর ওষুধ অনুযায়ী দেখুন": per supplier % paid back / waiting / refused N times (+ tip to buy smaller lots or get return terms in writing); medicines that went bad 2+ times in the period (+ link to adjust reorder levels).
- A destroyed quarantine row is counted once (destruction row wins via `ref`). Money matches P&L "নষ্ট / মেয়াদ শেষ" sources.
- Owner dashboard: the "নজরে রাখুন" card shows one line for this month ("এই মাসে মেয়াদ / নষ্টে লোকসান ৳X" or "৳Y-এর নষ্ট ওষুধ দোকানে পড়ে আছে" + % paid back) → Expiry Claims; "দেখেছি" hides it until the amounts change.

## নষ্ট ওষুধের তালিকা আর আগাম সতর্কতা (2026-11-15)
- **List:** tap the total on the লোকসানের হিসাব card ("কোন কোন ওষুধ — তালিকা") or open `/pharmacy/expiry-claims?list=1` (Stock → মেয়াদ শেষের পথে has a link). `lossItems()` in expiryLoss.js: one row per medicine / batch that went bad in the period — expiry date, quantity, value, kind (মেয়াদ শেষ · ভাঙা / নষ্ট · মেয়াদের আগে ফেরত), outcome (দোকানে — ফেরত দিন · কোম্পানির উত্তরের অপেক্ষায় · টাকা ফেরত পেয়েছেন · লোকসান), date and challan / supplier / destruction note. Filters: period, kind, outcome, search. Tap a row → its step tab. Footer link → Stock expiring tab (what will expire).
- **Step alerts (bell):** Settings → স্টক ও মেয়াদ → "মেয়াদ শেষের কত দিন আগে জানাবে" (chips ৯০ / ৬০ / ৩০ / ১৫ / ৭, default ৬০ / ৩০ / ৭, `stk_settings.inventory.expiryStages`). Each batch shows under the nearest stage it has reached, one alert per stage ("Nটা ব্যাচের মেয়াদ X দিনের মধ্যে শেষ — ৳Y", names, "আগে বিক্রি করুন বা কোম্পানিকে ফেরত দিন" → Stock expiring tab); red ≤ 7 days, amber ≤ 30. The id carries stage + batches, so reaching a new stage is a new unread alert. Replaces the old single "৩০ দিনের মধ্যে" alert.
- **Expiry day:** batches the app took off sale today (auto quarantine) → red "আজ মেয়াদ শেষ — Nটা ব্যাচ বিক্রি বন্ধ করা হয়েছে · কোম্পানিকে ফেরত দিন" → this page.
- **Waiting too long:** bad stock held 30+ days → "৳X-এর নষ্ট মাল ৩০ দিনের বেশি পড়ে আছে — যত দেরি, কোম্পানি তত কম নেয়".
- The old "মেয়াদের সতর্কতা" select is now labelled "মেয়াদের তালিকায় কত দিন আগে থেকে দেখাবে" (it sets which near-expiry batches appear in step ১ / Stock).

## একটা বা অনেকগুলো একসাথে ফেরত (2026-11-15)
- Step ১ is grouped **by supplier** (`returnCands()` + `supplierOf()` — the same rule the challan builder uses: preferred supplier for the medicine's company). Each group: name, count, value, "সব বাছুন" (tri-state) and **সব ফেরত দিন**. Each item: tick + its own **ফেরত দিন**.
- Ticking shows a sticky bar: "N টি বাছাই · ৳X" + supplier name or "M জন সাপ্লায়ার — প্রত্যেকের আলাদা চালান হবে", **বাদ দিন**, and the action.
  - One supplier → the challan builder opens with all ticked items (quantities still editable).
  - Several suppliers → `BulkChallans`: one challan per supplier, created together (basis কেনা দাম / MRP, full quantities). A company's goods never go on another supplier's challan.
- Builder takes `preKeys` (several pre-ticked items of one supplier).
