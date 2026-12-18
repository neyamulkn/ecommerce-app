# নতুন কেনা ও কেনার ইতিহাস / New Purchase & Purchase History
**Portal:** Pharmacy · **Menu:** কেনা → নতুন পারচেজ · পারচেজের ইতিহাস (topbar "পারচেজ" shortcut; bottom nav for store / purchase_manager) · **Routes:** `/pharmacy/purchase`, `/pharmacy/purchase-history` · **Who:** MGMT, store, purchase_manager (`PURCHASE`); cost visible (they enter it); `approve_purchase` for approval mode · **Plan/add-on:** all plans; AI invoice scan = add-on `ai_scan` · **MVP phase:** 1 (AI invoice scan = 2)

## 1. What it does
Records goods bought from a supplier's invoice (walk-in distributor, local depot, or a connected supplier without a PO). For each line: medicine, purchase unit (Box…), qty, free/bonus qty, batch no, expiry, and price entered any one way — per unit, invoice total, or % off MRP — the other two are worked out. Supplier schemes ("১০ বক্স কিনলে ১ ফ্রি") are suggested. Saving the purchase is a **stock-in**: new batches, `purchase` movements, **WAC recalculated**, supplier বাকি increases by the unpaid part, and waiting customer requests flip to "মাল এসেছে". Short-expiry lines (expiry < 6 months by default) need a reason and alert the owner. With the AI Scan add-on, a photo of the supplier invoice becomes draft lines that a human checks. History lists every purchase/GRN with filters, detail, reprint, "ফেরত" and "আবার অর্ডার".

**কোথা থেকে কিনলেন — সাপ্লায়ার / বাজার বা অন্য দোকান.** Market purchases (Mitford, another pharmacy, a wholesaler with no account) need no supplier set-up: shop name and phone are optional, payment defaults to "পুরো টাকা দিয়েছি"; "কিছু বাকি" asks for the shop name and keeps the due on that shop's record (created on the fly as a local supplier `kind: 'shop'`, reused next time from the name list). No name → one shared "বাজার (নগদ কেনা)" record.

### 2026-11-14 — real-life rules
- **Expired goods are never bought in** — LineForm shows "মেয়াদ শেষ মাল কেনা যাবে না — সাপ্লায়ারকে ফেরত দিন"; scanned expired lines block "কেনা সেভ করুন" with a red line; `savePurchase` refuses them too. Short expiry still needs a reason (scan uses the same months setting now, not a fixed 180 days).
- **বিলের তারিখ** (supplier bill date) is stored as `purchases[].invoiceDate` (cannot be in the future; the invoice scan fills it).
- New batches carry the MRP printed on them (`batches[].mrp`, per base unit) — see price-update.md.

### Smart Stock Receiving (2026-11-14, from the "ফার্মেসি স্টক সিস্টেম" chat)
- **Continuous scan:** "বারকোড" → a pack is scanned → the line form opens with the medicine, unit and the last purchase rate filled → qty/batch/expiry → **যোগ করে পরেরটা** → the scanner opens again ("পরের প্যাকেট স্ক্যান করুন — N টা যোগ হয়েছে", footer **শেষ — N টা ওষুধ, মোট ৳…**). Lines collect in the list, then "কেনা সেভ করুন" (stock + ledger + supplier book). Starting with "+ ওষুধ" keeps the old name-search flow.
- **প্যাকেটের লেখা পড়ুন (AI)** — a second mode in the same scan box, only with the `ai_scan` add-on (barcode stays free): a photo of the strip/box text → read text shown → matched medicine with % → batch + expiry read; **quantity is never guessed from the photo** (the next step asks it). Blurry photo → "পড়া যায়নি — আলো বাড়িয়ে আবার তুলুন". If the pack is not in the shop's list but is in the Global Medicine Master → "দোকানে যোগ করে লাইনে নিন". Real build: OCR (cheap) → parser → master match; AI only for hard labels (Barcode → OCR → AI fallback).
- **Global Master in the medicine search:** typing a name the shop doesn't stock shows "দোকানের তালিকায় নেই — সব ওষুধের তালিকায় আছে" rows → **+ দোকানে যোগ করে নিন** adds it to My Medicines (`medFromGlobal`: usual pack, cost ≈ 84% of MRP, reorder 5 strips — edit later) and opens it in the line. Not found anywhere → "নতুন ওষুধ যোগ করুন" (admin approval, usable at once — already built).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header card | source Segmented (সাপ্লায়ার · বাজার / অন্য দোকান); supplier (✓ connected), companies, বাকি badge, schemes count, invoice no, date — or shop name (with earlier shops suggested) + optional phone, memo no | — |
| Waiting requests note | "চাওয়া ওষুধ (অপেক্ষায়): …" + `UnknownRequests` | — |
| Lines card (`data-tour="purchase-lines"`) | lines with qty × rate, free, batch, expiry, short-expiry badge, total | "+ ওষুধ" · "স্ক্যান" (barcode) · "ইনভয়েস স্ক্যান (AI)" |
| Short-expiry limit select | ৩/৬/৯/১২ মাস (`inventory.short_expiry_months`) | — |
| Add-line Drawer (`LineForm`) | medicine, pack text, unit, qty, free, scheme hint (+N ফ্রি), batch, expiry (amber if short), price mode Segmented, computed rate/total/% off MRP, "স্টকে উঠবে … · ফ্রি সহ আসল খরচ ৳/ট্যাবলেট" | ওষুধ যোগ করুন |
| `ShortExpiryBox` | "মেয়াদ কম: মাত্র N দিন বাকি (সীমা ৬ মাস)" + reason select | — |
| Barcode `ScanSheet` (Modal) | camera/typed code → medicine+unit; unknown → link | লিংক করে লাইনে যোগ |
| AI invoice scan ReviewModal (to build) | photo left, lines right: what AI read, matched medicine, confidence colour, qty/free/batch/expiry/rate, warnings | "যাচাই করা লাইনগুলো যোগ করুন" |
| Summary card (sticky) | lines, total, "এখন কত দিলেন" (→ বাকি), method | কেনা সেভ করুন (`data-tour="purchase-save"`) |
| Purchase History | range chips (৭/৩০ দিন/সব/তারিখ), supplier filter, search; detail DetailDrawer, print (`PrintHeader`), ফেরত, আবার অর্ডার | — |

## 3. User flows
1. **Manual invoice** (store): পারচেজ → supplier Rahman Medicine → invoice RMD-5521 → "+ ওষুধ" → Napa 500 → Box × 10, free 1 (scheme suggested) → batch NP2501, expiry → price "MRP থেকে %" 15 → line shows rate/total → add more lines → paid ৳5,000 bKash → save → toast "পারচেজ সেভ হয়েছে — PUR-…, স্টক বেড়েছে" → `/pharmacy/stock`.
2. **Short expiry**: expiry in 48 days → amber box → pick "সাপ্লায়ার মেয়াদের আগে ফেরত নেবে (লিখিত)" → owner gets SMS/app alert, audit row.
3. **AI invoice scan** (add-on): "ইনভয়েস স্ক্যান (AI)" → photo → server OCR + matching → ReviewModal: each line ≥95 green, 75–94 amber (pick from alternatives), <75 red (manual) → user fixes batch/expiry/qty → "যোগ করুন" → normal lines → save as usual.
4. **History → return**: পারচেজের ইতিহাস → PUR-1931 → "ফেরত" → purchase-returns.md with the bill preselected; "আবার অর্ডার" → draft PO with the same lines.

## 4. Business rules
- **AI invoice scan ("ছবি থেকে (AI)", add-on `ai_scan` — same add-on as Rx scan):** photo (camera), gallery/WhatsApp image or PDF → `scanInvoice()` → review sheet `purchase/InvoiceScanSheet.jsx` → "N টা ওষুধ কেনায় যোগ করুন". Lines are coloured: green ≥95% ready; amber 75–94% = tap the right medicine chip ("ঠিক ওষুধটায় চাপ দিন"); red = not in catalog → "ওষুধ বাছুন" (MedPicker) or "এই লাইন বাদ দিন". Only fields the AI could not read (batch, MM/YY expiry) are asked inline. The add button stays "আগে N টা লাইন দেখুন" until every line is resolved. Footer compares the printed invoice total with our sum ("মিলেছে (বাদ ৳১৮০)" / "মেলেনি — ৳X পার্থক্য").
- Scan rules: AI never saves (the user taps add, then still saves the purchase); never invents a medicine (catalog matches only, candidates shown); rates come from the invoice and are compared with the last purchase on the normal line; added lines carry an "AI স্ক্যান" badge and stay editable by tapping; short-expiry lines from a scan must get a reason before "কেনা সেভ করুন" (button disabled with a red hint). Invoice number fills itself when empty. Row order is fixed when the read arrives (red, amber, then green) so rows never jump while tapping.
- Making it real: replace only `scanInvoice()` (`src/portals/pharmacy/purchase/invoiceScan.js`) with `POST /api/v1/pharmacy/purchases/scan`; response shape is documented in that file. Backend: vision OCR → line parser → catalog matcher (brand + strength + company, aliases, this supplier's past purchases) → confidence; keep the photo (private S3) and raw JSON with the purchase (`purchase_scans`: id, pharmacy_id, supplier_id, file_path, raw_json, model, created_by, purchase_id) for audit and matcher training; meter usage per tenant for the add-on.
- **Fast invoice entry (2026-11-14 field-test fix):** medicine is picked by typing (shared `src/ui/MedPicker.jsx`, same ranking as POS: brand, Bangla, generic, company, barcode — never a dropdown). After a pick the cursor jumps to quantity; Enter = "যোগ করে পরেরটা" (line saved, picker opens again for the next invoice line); "যোগ করে শেষ" closes. Tapping a saved line reopens it for editing.
- **Last rate prefilled:** the rate box is filled with the last purchase rate of that medicine (same unit, else converted by the pack chain; fallback = WAC cost) with "আগের বার কিনেছিলেন ৳X (N দিন আগে)". A rate >5% above last shows "⚠ দাম বেড়েছে". Real build: `GET /api/v1/pharmacy/medicines/{id}/last-purchase?unit=` (tenant scoped).
- **Expiry is required and typed as on the box: MM/YY** ("04/28", Bangla digits accepted) → stored as the last day of that month; the line shows "এপ্রিল ২০২৮ পর্যন্ত". No default expiry ever (the old +540-day default is gone). Batch is required when Settings → Inventory `batchMandatory` is on. Missing fields are listed in one line ("বাকি আছে: ব্যাচ নম্বর, মেয়াদ") instead of a silently disabled button. Server must validate the same.
- Page / menu name is **মাল কেনা** everywhere (menu, topbar "+ মাল কেনা", page title). Unknown-medicine requests and the waiting list sit below the purchase lines so data entry comes first.
- **Stock-in rule**: purchase/GRN is the normal way new goods enter stock (owner decision "কেনা সেভ করলেই স্টক বাড়বে").
- **Price modes** (per purchase unit): `rate` given → `total = rate × qty`; `total` given → `rate = total / qty`; `% off MRP` given → `rate = MRP_per_unit × (1 − pct/100)`. Server recomputes from the mode + value; client numbers are previews.
- **Free goods dilute cost**: `cost_per_base = line_total / ((qty + free) × unit_base)`. Batch qty = `(qty + free) × unit_base`.
- **Schemes**: valid (`valid_till ≥ today`) scheme for (supplier, medicine, unit): `scheme_free = floor(qty / buy_qty) × free_qty`; suggested, not forced.
- **WAC** on save: per medicine `wac = (sellable_before × wac + Σ in_qty × in_cost) / (sellable_before + Σ in_qty)`; history row; 4-decimal precision.
- **Batch & expiry**: batch no required when `inventory.batch_mandatory` (default on) — never auto-generated; expiry required, must be a future date; already-expired goods cannot be received (reject, return to supplier). Expiry < `short_expiry_months × 30` days → reason required + owner alert.
- Same batch no + expiry already in stock → tops up that batch (cost stays per batch receipt via `batch_receipts` or new batch row — see §10).
- New batch MRP = medicine current MRP (or invoice MRP if entered).
- **Supplier due**: `due += total − paid`; paid part writes a `payment` (out) on the chosen account (Cash/bKash/Nagad/Bank/Card). Paid ≤ total.
- Waiting `medicine_requests` for received medicines (`requested/planned/ordered`) → `received` (customers can be notified, requests-lost-demand.md).
- Approval mode (setting): purchases above ৳X need `approve_purchase` before stock-in (status `pending_approval`).
- **AI scan rules**: AI never invents a medicine (match only to catalog/master; unknown → "নতুন ওষুধ যোগ করুন"), never sets stock or saves by itself; every line confirmed by a human; confidence ≥95 green · 75–94 amber with alternatives · <75 red manual; totals cross-checked with invoice total (mismatch warning); photo kept with the purchase.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `purchases` | `id`, `pharmacy_id`, `outlet_id`, `number` (PUR-1931), `supplier_id`, `supplier_invoice_no`, `invoice_date`, `purchase_order_id` null, `goods_receipt_id` null, `subtotal`, `discount`, `total`, `paid`, `due_added`, `status` (pending_approval/posted/void), `scan_id` null, `invoice_file_id` null, `created_by`, `approved_by`, `posted_at` | unique `(pharmacy_id, supplier_id, supplier_invoice_no)` warn-on-duplicate; index `(pharmacy_id, posted_at)` |
| `purchase_lines` | `id`, `purchase_id`, `pharmacy_medicine_id`, `unit_code`, `qty`, `free_qty`, `base_qty`, `free_base_qty`, `price_mode` (rate/total/pct), `rate`, `line_total`, `pct_off_mrp`, `cost_per_base`, `batch_no`, `expiry_date`, `mrp_per_base`, `batch_id`, `scheme_id` null, `short_expiry_reason` null | |
| `supplier_schemes` | `id`, `pharmacy_id`, `supplier_id`, `pharmacy_medicine_id`, `unit_code`, `buy_qty`, `free_qty`, `note`, `valid_till` | managed in suppliers.md |
| `short_expiry_alerts` | `id`, `pharmacy_id`, `source` (purchase/grn), `ref_id`, `pharmacy_medicine_id`, `batch_no`, `expiry_date`, `days`, `reason`, `by`, `at` | owner alert log |
| `invoice_scans` | `id`, `pharmacy_id`, `file_id`, `status` (processing/review/applied/discarded), `supplier_guess_id`, `invoice_no_guess`, `total_read`, `model`, `cost_tokens`, `created_by`, `at` | add-on usage metering |
| `invoice_scan_lines` | `invoice_scan_id`, `raw_text`, `matched_medicine_id` null, `alternatives` json, `confidence`, `unit_code`, `qty`, `free_qty`, `batch_no`, `expiry_date`, `rate`, `state` (pending/confirmed/rejected) | |
| `payments` | finance table (dir out, party supplier, method, account, ref purchase) | see finance.md / suppliers.md |
| `medicine_cost_history` | WAC trail | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/pharmacy/purchases/preview-line` | `medicine_id`, `unit_code`, `qty`, `free_qty`, `price_mode`, `value`, `expiry`, `supplier_id` | `{ rate, line_total, pct_off_mrp, cost_per_base, stock_in_text, scheme?, short_expiry? }` | `purchase.create` |
| POST | `/api/v1/pharmacy/purchases` | `supplier_id`, `supplier_invoice_no`, `invoice_date`, `lines[]`, `paid`, `payment_method`, `idempotency_key` | `PurchaseResource` (+ `wac_changes[]`) | `purchase.create` — `savePurchase` + `stk_recordPayment(adjustDue:false)` + `stk_logShortExpiry` |
| POST | `/api/v1/pharmacy/purchases/{id}/approve` | — | `PurchaseResource` | `approve_purchase` |
| GET | `/api/v1/pharmacy/purchases` | `from`, `to`, `supplier_id`, `q` | `PurchaseResource[]` (incl. GRN-created) | `purchase.view` |
| GET | `/api/v1/pharmacy/purchases/{id}` | — | detail with lines, payments | `purchase.view` |
| GET | `/api/v1/pharmacy/purchases/{id}/pdf` | — | PDF (কেনার রেকর্ড) | `purchase.view` |
| POST | `/api/v1/pharmacy/purchases/{id}/reorder` | — | draft `PurchaseOrderResource` | `purchase.create` — `createPO` |
| POST | `/api/v1/pharmacy/invoice-scans` | multipart `photo`, `supplier_id?` | `{ scan_id, status: processing }` | `purchase.create` + add-on `ai_scan` |
| GET | `/api/v1/pharmacy/invoice-scans/{id}` | — | scan with lines (poll / broadcast) | same |
| POST | `/api/v1/pharmacy/invoice-scans/{id}/lines/{lineId}` | `state`, corrections | line | same |
| POST | `/api/v1/pharmacy/invoice-scans/{id}/discard` | — | 204 | same |

## 7. Backend responsibilities (not visible on screen)
- `PurchaseService::post()` — FormRequest `StorePurchaseRequest` (batch/expiry rules, short-expiry reason, paid ≤ total, units valid); one DB transaction: lock `suppliers` row + affected `pharmacy_medicines` rows (sorted ids); insert purchase + lines; `StockLedger::in()` per line (batch create/top-up, movement `purchase`); WAC update + cost history; supplier ledger entry `purchase` (+total) and, if paid, `payment` (−paid) + finance account movement; requests → `received`; short-expiry alerts. Idempotency key prevents double save on retry.
- Duplicate supplier invoice no → 409 warning unless `force`.
- AI scan: `ProcessInvoiceScan` job (queue `ai`) → OCR/LLM extraction → `CatalogMatcher` (same search as POS: brand/alias/sound/typo, restricted to catalog + master) → lines with confidence + alternatives; no stock or price written until the user saves the purchase. Usage counted for the `ai_scan` add-on; if AI is down → "ছবি পড়া যাচ্ছে না — হাতে লিখুন".
- Policies: `PurchasePolicy@create` (PURCHASE roles), `@approve` (`approve_purchase`), `@view`; add-on middleware `EnsureAddon:ai_scan`.
- Events: `PurchasePosted` → `RequestsReceived` (notify waiting customers via requests module), `ShortExpiryAccepted` → owner SMS/push (queue `sms`, `notifications`), `WacChanged` → reports cache; `PurchaseAwaitingApproval` → approvers.
- Audit: purchase posted (supplier, total, paid, lines), approval, short-expiry acceptance, duplicate-invoice override.
- Performance: preview endpoint is cheap (no writes); scheme lookup cached per supplier.

## 8. Integrations with other modules
- Stock (batches/movements/WAC), Suppliers (ledger, schemes, terms), Finance (payment out, accounts), Requests (waiting → received), Purchase orders/GRN (GRN creates a purchase with `goods_receipt_id`), Purchase returns (from a purchase), Medicines (unknown item → add medicine), Barcodes (link unknown code), Reports (purchase report), DGDA (controlled-drug receipt ledger).

## 9. Edge cases
- Network drop on save → retry with the same idempotency key → same PUR returned.
- Medicine with no stock yet → WAC = incoming cost.
- Line with qty 0 and only free goods → cost per base 0 → WAC dilutes (allowed, flagged).
- Purchase voided by owner within 24 h with no sales from its batches → reverse movements + ledger; otherwise use purchase returns.
- Supplier on credit limit (`supplier_terms.credit_limit`) exceeded → warning only (it's the supplier's risk).

## 10. Open questions
- Same batch no received twice at different costs: one batch row with blended cost, or separate `batch_receipts` rows?
- Approval threshold for purchases (amount) — tenant setting?
- Should invoice date (prototype field is not stored) drive supplier payment terms?
- AI invoice scan pricing per scan vs flat add-on.

## 11. Prototype reference
- Screens: `src/portals/pharmacy/Purchase.jsx` (`LineForm`, `ShortExpiryBox`, `PAY_LABEL`), `PurchaseHistory.jsx`, `P2_shared.jsx` (`ScanSheet`, `UnknownRequests`, `PrintHeader`).
- Actions: `savePurchase` (`src/mock/store.jsx`; also writes the supplier's invoice for a connected supplier — `supplierSync.supBill`), `stk_quickSource({ name, phone })` (market / shop record), `stk_recordPayment`, `stk_logShortExpiry`, `stk_setSetting('inventory','shortExpiryMonths')`, `createPO` (shared).
- State: `purchases`, `stk_pastPurchases` (PUR-1931, 1902, 1877, 1850), `stk_schemes` (SCH-1…4), `stk_shortExpiry` (SXA-1), `SHORT_EXPIRY_REASONS`, `PAY_METHODS`; WAC in `src/lib/stock.js` `applyWac`.
- Tour ids: `purchase-lines`, `purchase-save`.
- Prototype gaps: AI invoice scan is **not built** (only barcode scan) although `ai_scan` is described as "ইনভয়েস / প্রেসক্রিপশন ছবি থেকে লাইন"; batch no is optional (falls back to `B{id}`) despite `batchMandatory: true`; already-expired goods can be saved with a short-expiry reason; invoice date isn't saved.

## আপডেট ২০২৬-১১-১৫: "আগের মতো"

- **কোথায়:** সাপ্লায়ার বাছলে "কেনা ওষুধ" অংশের ওপরে লেখা থাকে "আগের মতো — {সাপ্লায়ার}-এর শেষ বিল ({তারিখ}): …"।
- **এক চাপে কী হয়:**
  - শেষ বিলের ওষুধ, পরিমাণ আর দাম ভরে যায়।
  - লাইনগুলো `draft` হিসেবে আসে, লাল লেখা সহ: "নতুন বিলের ব্যাচ ও মেয়াদ দিন"।
  - প্রথম লাইনের ফর্ম নিজে থেকে খোলে। "ঠিক আছে" চাপলে পরের যে লাইনে ব্যাচ-মেয়াদ বাকি, সেটা নিজে খোলে।
- **যতক্ষণ কোনো লাইনে ব্যাচ-মেয়াদ বাকি,** "কেনা সেভ করুন" বন্ধ থাকে। আগের নিয়ম আগের মতোই: মেয়াদ বাধ্যতামূলক, মেয়াদ শেষ মাল কেনা যাবে না।
- **আগে থেকেই ছিল:** শেষ কেনা দাম নিজে বসে যাওয়া (`lastRateOf`), ছবি থেকে (AI) ইনভয়েস পড়া, বারকোড স্ক্যান।
- **Backend:** `GET /api/v1/pharmacy/purchases/last?supplier_id=` → শেষ বিলের লাইন।

## সহজ করা হয়েছে (২০২৬-১১-১৫, মালিকের অনুরোধে — প্রতিদিন ২–৫টা বিল তোলার কাজ)
- **উপরে:**
  - সাপ্লায়ার এখন খুঁজে বাছা যায়, প্রতিটার পাশে দেখায় বাকি, অ্যাপে যুক্ত কিনা আর কোম্পানি।
  - "বাজার / অন্য দোকান থেকে নগদে কিনেছেন?" এখন ছোট একটা লিংক — আগে উপরে আলাদা একটা টগল ছিল।
  - বিল নম্বর আর তারিখ যেমন ছিল তেমন।
- **ওষুধের অংশ:**
  - সবার আগে বড় বোতাম **"বিলের ছবি তুলুন — AI লাইন বসাবে"**। পাশে "হাতে লিখুন" আর "বারকোড"।
  - "আগের মতো — শেষ বিল এক চাপে" আগের মতোই আছে।
  - মেয়াদের সতর্কতার সীমা (মাস) এই পাতা থেকে সরে শুধু সেটিংসে থাকছে; এখানে এক লাইনে লেখা থাকে।
- **একটা লাইন লেখা:**
  - দামের **একটাই ঘর**: "দর প্রতি বক্স" (আগের দর নিজে বসে)। "মোট টাকা দিয়ে লিখুন" আর "MRP থেকে % দিয়ে লিখুন" ছোট লিংকে।
  - **ফ্রি / বোনাস** ঘর তখনই দেখায় যখন সাপ্লায়ারের অফার আছে, বা কেউ "+ ফ্রি পেয়েছেন?" চাপে।
  - নিচের তিনটা বাক্সের জায়গায় এখন **এক লাইনে সারাংশ**: মোট · দর · MRP থেকে কত কম · স্টকে কতটা উঠবে।
  - **কেনা দর MRP-র বেশি হলে** লাল সতর্কবার্তা: "একক বা দাম ঠিক আছে কি? এভাবে বেচলে লোকসান"। সারাংশে তখন লেখে "MRP-র চেয়ে …% বেশি"।
- **তালিকায় নেই এমন ওষুধ:** "এখানেই নতুন ওষুধ যোগ করুন" — "ওষুধ যোগ"-এর সেই একই ছোট ফর্ম drawer-এর ভেতরেই খোলে। সেভ করলেই সেই লাইনে ফিরে আসে, পরিমাণের ঘরে cursor থাকে।
  - আগে এটা অন্য পাতায় নিয়ে যেত, আর অর্ধেক লেখা বিল হারিয়ে যেত।
- **তারিখের বাগ (সব জায়গায় প্রভাব ফেলত):**
  - `lib/format.js`-এর `daysFromNow` UTC-তে তারিখ বানাত। ফলে বাংলাদেশে "আজকের তারিখ" হতো গতকালের — বিলের তারিখ দেখাত ১৪/১১।
  - আর `daysUntil(আজকের তারিখ)` আসত −১, মানে আজ মেয়াদ শেষ হওয়া ওষুধকে "গতকাল শেষ" ধরা হতো।
  - এখন দুটোই স্থানীয় তারিখে হিসাব করে।
  - আরও ২৪ জায়গায় `toISOString().slice(0, 10)` দিয়ে তারিখ বের করা হয় — এগুলো আলাদা করে দেখতে হবে (কিছু জায়গায় ইচ্ছা করেই UTC-তে তুলনা)।
- **যাচাই:**
  - Napa 500: আগের দর ৳১০২ নিজে বসল; অফার থাকায় ফ্রি ঘর দেখাল; ৳১৫০০ দিলে লাল সতর্কবার্তা এলো।
  - "Purchtest 5" এখানেই নতুন ওষুধ হিসেবে যোগ হয়ে লাইনে ফিরল।
  - ফোনের মাপে (৩৭৫px) পাশে বেরিয়ে যায় না।
  - ১২টা মূল পাতা কোনো error ছাড়া খোলে।
  - Build পাস করেছে।
- **২০২৬-১১-১৫ (পরে, মালিকের মত):**
  - উপরের দুই tab ফিরিয়ে আনা হয়েছে — **"সাপ্লায়ারের বিল" | "বাজার / অন্য দোকান"**। tab বদলালে ঘরগুলোও বদলায়:
    - সাপ্লায়ারের বিল → সাপ্লায়ার খোঁজা, ইনভয়েস নম্বর আর বিলের তারিখ।
    - বাজার → দোকানের নাম আর মোবাইল (দুটোই ঐচ্ছিক), মেমো নম্বর আর কেনার তারিখ, আর "পুরো টাকা দিয়েছি / কিছু বাকি"।
  - **সাপ্লায়ার বাছলে তার তথ্য-কার্ড দেখায়:**
    - অ্যাপে যুক্ত কিনা, প্রধান সাপ্লায়ার কিনা, ডেলিভারি কখন।
    - চারটা ছোট বাক্স: তার কাছে কত বাকি (বা অগ্রিম), শেষ বিল কবে, চলতি অফার কয়টা, ফোন (চাপলে কল হয়)।
    - কোম্পানি, শেষবার কী কী নিয়েছিলেন, অফারের তালিকা, আর "সাপ্লায়ারের খাতা দেখুন →"।
- **নতুন সাপ্লায়ার এখান থেকেই (২০২৬-১১-১৫):**
  - সাপ্লায়ার খোঁজার ঘরে না পেলে আসে "+ “xxx” নতুন সাপ্লায়ার হিসেবে যোগ করুন"।
  - চাপলে ছোট ফর্ম (`NewSupplierFields.jsx` — সাপ্লায়ার পাতাতেও এটাই): নাম, মোবাইল, কোম্পানি (ঐচ্ছিক), আর **আগের হিসাব দুই দিকেই — "আমি দেব" বা "সে দেবে"**।
  - সেভ করলেই বিলে বাছা হয়ে যায়, বিল যেমন ছিল তেমনই থাকে।
  - একই মোবাইল নম্বর দুবার দিলে আটকে দেয়।
  - এই নম্বরে সাপ্লায়ার পরে অ্যাপে যুক্ত হলে আগের পুরো খাতাসহ জুড়ে যায়।

## ব্যাচ আর মেয়াদ কম লেখা (২০২৬-১১-১৬, মালিক: "process ta complex lagse … real life use easy process add koro with automation")
**কখন লেখা হয়:** মাল হাতে এলে (এই পাতা বা "মাল বুঝে নিন")। অর্ডারের সময় লাগে না। মেয়াদ থাকে বাক্সে আর ছাপা বিলে; ব্যাচ লাগে শুধু কোম্পানির রিকলে, হাতে লেখা মেমোতে প্রায়ই থাকে না। **কিছুই নিজে থেকে আন্দাজে বসে না।**
1. **অ্যাপে যুক্ত সাপ্লায়ার বাছলে** (লাইন যোগের আগে) নীল কার্ড: "{সাপ্লায়ার}-এর মাল পথে আছে (PO-77) — ব্যাচ আর মেয়াদ সাথেই আসে, শুধু গুনে নিন · মাল বুঝে নিন →" (পথে কিছু না থাকলে "অ্যাপে আছে — মাল এলে 'মাল বুঝে নিন'-এ শুধু গুনে নিন")। কাগজের মেমো হলে এই পাতা আগের মতোই চলে।
2. **ব্যাচ ঐচ্ছিক — ছোট আর মাঝারি দোকানে শুরু থেকে; বড় দোকানে বাধ্যতামূলক।** মালিক সেটিং → স্টক ও মেয়াদ → "ব্যাচ নম্বর বাধ্যতামূলক" দিয়ে বদলান (`batchRequiredOf` in `lib/shopSize.js`; seed-এ আর `batchMandatory` বসানো নেই)। ঐচ্ছিক হলে লাইন ফর্মে **মেয়াদ আগে**, তারপর "ব্যাচ (ঐচ্ছিক)"। খালি ব্যাচ → অ্যাপ নিজের নম্বর (`B{id}`) রাখে, FEFO চলে। মেয়াদ সবসময় লাগে।
3. **"গতবার: NP2311 · মেয়াদ ০১/২৭ — বাক্সে একই লেখা থাকলে চাপুন · একই — বসান":** এই ওষুধের শেষ ব্যাচ-মেয়াদ (এই সাপ্লায়ারের বিল আগে, তারপর যেকোনো বিল, তারপর স্টকের নতুনতম ব্যাচ; শুধু আসল ব্যাচ নম্বর, শুধু মেয়াদ বাকি থাকলে)। এক চাপে দুটো ঘর ভরে। ঘর দুটো ভরা থাকলে দেখায় না। কোড: `lastLotOf` (Purchase), বোতাম LineForm-এ।
4. **মেয়াদ লেখা:** শুধু সংখ্যা — "০৪২৮" → "04/28", "০৪২০২৮" → "04/2028"; "/" নিজে বসে, বাংলা সংখ্যাও চলে (`expMask`)। নিচে "এপ্রিল ২০২৮ পর্যন্ত"।
- আগে থেকে যা আছে: বিলের ছবি (AI) ব্যাচ-মেয়াদসহ লাইন পড়ে; "আগের মতো"; অ্যাপে না থাকা সাপ্লায়ারের পাঠানো অর্ডার এক চাপে ভরা।
- **ওপরের অংশ ছোট আর সিদ্ধান্ত কম (২০২৬-১১-১৬, মালিক: "base decision nite na hoy"):**
  - ট্যাবের নাম **"সাপ্লায়ার থেকে" | "বাজার / দোকান থেকে"** (আগে "সাপ্লায়ারের বিল" | "বাজার / অন্য দোকান" — "বিল" শুনে মনে হতো টাকা দেওয়ার পাতা)।
  - **সাপ্লায়ার নিজে থেকে বাছা:** SMS / ফোনে পাঠানো খোলা অর্ডার থাকলে সেই সাপ্লায়ার (মাল সম্ভবত সেটাই), নইলে শেষ বিল যার কাছ থেকে, নইলে প্রথমজন।
  - সাপ্লায়ারের তথ্য **এক লাইনে:** "বাকি ৳১৮,৫০০ · ২টা অফার — লাইনে নিজে বসবে · বিস্তারিত ▾" (চাপলে আগের পুরো কার্ড: ব্যাজ, শেষ বিল, ফোন, কোম্পানি, অফার, খাতা)। কোড: `SupplierInfo` + `SupplierDetails`।
  - "মাল পথে আছে — শুধু গুনে নিন · মাল বুঝে নিন →" কার্ড এখন **সাপ্লায়ারের ঠিক নিচে** (লাইন যোগ হলে লুকায়)।
  - "মেমো / ইনভয়েস নম্বর (ঐচ্ছিক)" — আগেও ঐচ্ছিক ছিল, এখন লেখা আছে। তারিখের নিচে "আজ বসানো — মেমোতে অন্য তারিখ থাকলে বদলান"।
  - ফোনে প্রথম স্ক্রিনেই "কেনা ওষুধ" (আর "বিলের ছবি তুলুন") দেখা যায়।
- **বদলেছে → এখন: আগে ওষুধ, সাপ্লায়ার অ্যাপ বসায় (২০২৬-১১-১৬, মালিক: "osud kenar time a supplier select korbe keno … ki ki kinbe ta select korbe"):** ওপরের দুই ট্যাব, সাপ্লায়ার বাছাই আর সাপ্লায়ারের তথ্য-কার্ড (ওপরের বিন্দুগুলো) আর নেই।
  - পাতা খুলে **"কী এসেছে?"**: অ্যাপে পথে থাকা মাল ("শুধু গুনে নিন →"), SMS / ফোনে পাঠানো খোলা অর্ডার ("{সাপ্লায়ার}-এর অর্ডার এসেছে? এক চাপে ভরুন" — প্রতিটা), মেমোর ছবি · হাতে লিখুন · বারকোড, "আগের মতো" (সবচেয়ে নতুন মেমো), আর মেমোর তারিখ (আজ বসানো)।
  - **প্রতি লাইনে "থেকে"** নিজে বসে: অর্ডার থেকে ভরলে সেই সাপ্লায়ার; মেমোর ছবিতে নাম পড়লে সেই সাপ্লায়ার; নইলে ওষুধটা শেষ যে মেমোতে ছিল তার সাপ্লায়ার; নইলে যে সাপ্লায়ার ঐ কোম্পানির মাল দেন (প্রধান / অ্যাপের আগে)। কিছুই না মিললে লাইনে লাল "কার কাছ থেকে? বাছুন" — না বাছলে সেভ হয় না। লাইন ফর্মে "থেকে" ঘরে বদলানো যায়: সাপ্লায়ার খোঁজা, "বাজার / দোকান থেকে নগদে", বা "+ নতুন সাপ্লায়ার" (নাম, মোবাইল, আগের বাকি — ছোট ফর্ম)। একবার বাছলে পরের বার সেটাই বসে (শেষ মেমো থেকে)। অফার শুধু সেই সাপ্লায়ারের লাইনে।
  - **সারাংশ সাপ্লায়ার ধরে ভাগ:** প্রতিজন — নাম, ওষুধ কয়টা, আগের বাকি, অ্যাপে আছে কিনা, মোট; "দিলেন: কিছু না (ডিফল্ট) / পুরো ৳… / নিজে ৳"; "বাকি ৳… → এই সাপ্লায়ারের খাতায়"; মেমো নম্বর (ঐচ্ছিক); দিলে কীভাবে। বাজার: "পুরো দিয়েছি / কিছু বাকি" + দোকানের নাম (বাকি হলে লাগে)।
  - **সেভ:** "২টা কেনা একসাথে সেভ করুন" → প্রতি সাপ্লায়ারের আলাদা কেনা (`savePurchase` একবার করে), আলাদা বাকি, আলাদা টাকা দেওয়া; অর্ডার থেকে ভরা লাইনের অর্ডার "বুঝে নেওয়া" হয়।
  - কোড: `Purchase` (মূল পাতা), `SupplierSummary`, `LineForm`-এ "থেকে" (`MARKET`, `guessSupplier`, `onNewSupplier`); `InvoiceScanSheet` এখন `supplierName`-ও পাঠায়। ডেমো ট্যুরের "o-purchase" ধাপের লেখা বদলানো হয়েছে।
  - **যাচাই:** Maxpro → নিজে ABC Pharma, Napa → নিজে Rahman; সারাংশ দুই ভাগ; Rahman "পুরো" দিয়ে সেভ → দুটো কেনা: Rahman ৳১০২ (দেওয়া, বাকি বদলায়নি ৳১৮,৫০০), ABC ৳২৮৫ (বাকি ৳৬,২০০ → ৳৬,৪৮৫)। ফোনের মাপে (৩৭৫px) পাশে বেরোয় না। Build পাস।
- **চেক করে ঠিক করা (২০২৬-১১-১৬, মালিক: "mal kenar process ta ki akon easy ase check koro"):**
  1. **মেমোর ছবি = একজন সাপ্লায়ার:** ছবির সব লাইনে একই "থেকে" — মেমোর মাথায় পড়া নাম, না পড়া গেলে লাইনগুলোর বেশিরভাগ যার কাছ থেকে আসে। আগে নাম না পেলে লাইন ধরে আলাদা আন্দাজ হতো, তাতে এক মেমো কয়েক খাতায় ভাগ হতে পারত। ডেমোর নমুনা মেমোর মাথায় এখন "Rahman Medicine Distribution" লেখা থাকে।
  2. **ফর্ম খুললে কার্সর লেখার ঘরে:** মেমো / অর্ডার থেকে ভরা লাইনে সরাসরি মেয়াদের ঘর, নতুন লাইনে পরিমাণ। আগে কার্সর "থেকে"-তে যেত আর তার তালিকা নিচের ঘর ঢেকে দিত।
  4. **মেমোর ছবিতেও ব্যাচ ঐচ্ছিক** (দোকানের নিয়ম মেনে, `batchRequiredOf`): মেমোতে ব্যাচ না থাকলে আর "ব্যাচ পড়া যায়নি" বলে আটকায় না; মেয়াদ না পড়া গেলে তবেই ঘর আসে।
  - **ব্রাউজারে চালানো (১৬ নভেম্বর):** মেমোর ছবি (ডেমো নমুনা) → মাথা থেকে "Rahman Medicine Distribution" পড়া → ৩টা রঙিন লাইন মিলিয়ে (Tofen বাদ, Zimax আর Ceevit নিশ্চিত) "৪টা ওষুধ কেনায় যোগ করুন" → ৪ লাইনেই "থেকে: Rahman", মেমো নম্বর RMD-5537 নিজে বসল → সেভ: Rahman-এর বাকি ৳১৮,৫০০ → ৳২৩,৪৯৪, ব্যাচ ছাড়া Ceevit-ও উঠল। হাতে Bislol → নিজে Karim Enterprise → "থেকে"-তে "Nur Pharma Agency" লিখে "+ নতুন" → মোবাইল দিয়ে যোগ → লাইনে বসল। Napa Extra → "থেকে: বাজার / দোকান থেকে নগদে" → সারাংশে "কিছু বাকি" → দোকানের নাম না দিলে সেভ বন্ধ + সতর্কতা → "Mitford Bazar Store", ৳১০০ দিলাম → "বাকি ৳১১০ → এই দোকানের খাতায়" → এক চাপে ২টা কেনা: Nur Pharma ৳১৯২ বাকি, Mitford ৳২১০ (৳১০০ দেওয়া, ৳১১০ বাকি)। পরীক্ষার ডেটা মুছে দেওয়া।
  3. **"গতবার" লট শুধু যদি তার মেয়াদ এখনো লম্বা থাকে** (কম-মেয়াদের সীমার বেশি)। পুরোনো লট সাধারণত আগের চালানের — দেখালে "মেয়াদ কম — কারণ বাছুন" বাড়তি ধাপ আসত।
## আরও সহজ (২০২৬-১১-২০, মালিক: "আরো user friendly easy process")
> সিদ্ধান্তের ইতিহাস (POS না মেমো, মূল প্রজেক্টের Invoice/Expense থেকে কী নেওয়া, ছাড়, শোধের তারিখ, প্ল্যাটফর্ম থেকে খোঁজা): [purchase-ui-decision.md](purchase-ui-decision.md)।

ফোনে একটা মেমো তুলে দেখা হয়েছে, তারপর এই ৫টা বদল। হিসাব, স্টক আর সেভের নিয়ম আগের মতোই (শুধু FE)।
1. **"কার কাছ থেকে?" একবারই:**
   - **বদলেছে → এখন:** উপরের "কার কাছ থেকে?" কার্ড (সাপ্লায়ার / বাজার বোতাম, সাপ্লায়ার খোঁজা, তারিখ + মেমো নং) **আর নেই।** পাতা খুললেই প্রথমে মেমোর ছবি আর ওষুধ খোঁজা।
   - প্রতি লাইনের "থেকে" অ্যাপ নিজে বসায় (আগের মতো)।
   - নিচে মোটের ঘরে প্রতি সাপ্লায়ারের নাম আর **"বদলান"**। চাপলে খোঁজার ঘর আসে (সাপ্লায়ার, "বাজার / দোকান থেকে নগদে", বা "+ নতুন সাপ্লায়ার")। ওই সাপ্লায়ারের সব লাইন আর তার টাকা / মেমো নং / ছাড় একসাথে সরে (`moveGroup`)।
   - "থেকে" অজানা লাইনগুলোর লাল ঘরে সরাসরি খোঁজার ঘর থাকে।
   - বাজার হলে দোকানের নাম এখানেই। "কিছু বাকি" বাছলে নাম লাগে, ঘর লাল হয়।
   - মেমো নং প্রতি সাপ্লায়ারের ঘরে (ঐচ্ছিক; ছবি থেকে পড়া নম্বর নিজে বসে)। একই মেমো আগে তোলা থাকলে সেখানেই সতর্কতা।
   - মেমোর তারিখ মোটের মাথায় এক লাইনে: "মেমোর তারিখ: আজ · বদলান"।
2. **এক ওষুধের ফর্ম এক পর্দায়:**
   - "থেকে" জানা থাকলে এক লাইন: "থেকে: Rahman · বদলান"। খোঁজার ঘর আসে শুধু না জানলে বা বদলাতে চাইলে।
   - একক বাছার বোতাম শুধু যখন ওষুধের একাধিক একক।
   - ব্যাচ ঐচ্ছিক হলে "+ ব্যাচ নম্বর (ঐচ্ছিক)" লিংকের পেছনে (বাধ্যতামূলক দোকানে আগের মতো ঘর খোলা)।
3. **কার্সর আগে পরিমাণে:** নতুন লাইনে কার্সর পরিমাণের ঘরে, "১" বাছা থাকে (লিখলেই বদলায়)। মেমো / অর্ডার থেকে ভরা লাইনে (পরিমাণ জানা) আগের মতো মেয়াদে। আগে নতুন লাইনেও মেয়াদে যেত, ফলে পরিমাণ ভুলে "১" থেকে যেত।
4. **খোঁজার লেখা:** মিল থাকলেও শেষ লাইন বলত "'napa' তালিকায় নেই — নতুন ওষুধ যোগ করুন"। এখন "“napa” — নতুন ওষুধ হিসেবে যোগ করুন"।
5. **উপরের দুই লিংক** ("আগের কেনা", "অর্ডার ও মাল বুঝে নেওয়া") `PageActions`-এ: বড় পর্দায় বোতাম, ফোনে "কাজ ▾" মেনু।
- **টেস্টে পাওয়া আরেকটা বিপদ, ঠিক করা (`ui/MonthYearPick.jsx`, সব পাতায় প্রভাব):** ফোনে মেয়াদের ঘরে চাপ দিলে মাস-বছরের তালিকা নিচ থেকে উঠে "যোগ করে শেষ" ঢেকে দিত। ৪ সংখ্যা লিখে অভ্যাসে নিচে চাপলে একটা মাস বাছা হয়ে মেয়াদ চুপচাপ বদলে যেত (টেস্টে ০৪/২৮ → ০৯/২৮)। এখন পুরো মেয়াদ লেখা হলেই (৪ বা ৬ সংখ্যা, মাস ১–১২) তালিকা নিজে বন্ধ হয়।
- **যাচাই (২০ নভেম্বর, ফোন ৩৭৫px + desktop ১২৮০px):** প্রথম পর্দায় ছবি + খোঁজা; Napa 500 → কার্সর পরিমাণে → ১০ → মেয়াদ ০৪২৮ লিখতেই তালিকা বন্ধ → যোগ; মোটে "Rahman · আগের বাকি ৳১৮,৫০০ · বদলান" → বাজারে সরানো → দোকানের নামের ঘর, "কিছু বাকি" → নাম ছাড়া সেভ বন্ধ, শোধ ৭ দিন; desktop-এ টেবিলে Seclo Enter → কার্সর পরিমাণে। সেভ করা হয়নি (ডেমো ডেটা বদলায়নি)। Build পাস, console-এ error নেই।

- **যাচাই (১৬ নভেম্বর):** Rahman বাছতেই "মাল পথে আছে (PO-77)" কার্ড; Napa 500 যোগে মেয়াদ আগে, ব্যাচ ঐচ্ছিক; "০৪২৮" → 04/28 · এপ্রিল ২০২৮; "গতবার: NP2311 · ০১/২৭" চাপতেই দুই ঘর ভরল। Build পাস। Store KEY v53।

## ChatGPT / Gemini আলাপ থেকে যা নেওয়া হলো (২০২৬-১১-২০, মালিক: "ja sotti real life a need and easy hobe sey gulai add koro")
আলাপ আর Gemini-র TSX পড়ে শুধু দোকানের প্রতিদিনের কাজে লাগে এমন ৭টা জিনিস নেওয়া হয়েছে।
1. **বাক্সে নতুন MRP:** ফর্মে "বাক্সে নতুন MRP? (দাম বেড়েছে)" লিংক। চাপলে "বাক্সে ছাপা নতুন MRP" ঘর আসে ("বাদ" দিয়ে সরানো যায়)। সেভে আগে `applyPriceUpdate` (scope `new_batches`, নোট "কেনার সময় বাক্সে নতুন MRP") চলে, তারপর নতুন ব্যাচ নতুন MRP নিয়ে ওঠে (`mrpPerBase`)। পুরোনো ব্যাচ আগের দামেই বিক্রি হয়। লাইনে "নতুন MRP" চিহ্ন দেখায়।
2. **দাম বাড়লে চোখে পড়ে:** কেনা দর গতবারের চেয়ে ৫%-এর বেশি হলে দরের নিচে "↑ ৳X বেশি" দেখায়। কিছু আটকায় না, শুধু চোখে পড়ে।
3. **এককের পাশে কয়টা:** "বক্স · ১০০টা / স্ট্রিপ · ১০টা"। বাজার থেকে কেনায় একক নিজে স্ট্রিপ বাছা থাকে (বাজারে সাধারণত পাতা কেনা হয়)। আগের রূপান্তরের অনুচ্ছেদটা সরানো হয়েছে।
4. **একই ওষুধ দুবার:** তালিকায় আগেই থাকলে জিজ্ঞেস করে: "নতুন লাইন (আলাদা ব্যাচ)" নাকি "আগের লাইনটা খুলুন"।
5. **আধা-তোলা মেমো হারায় না:** লাইনগুলো এই ফোনে / কম্পিউটারে নিজে রাখা থাকে (`care-purchase-draft`)। অন্য পাতায় গিয়ে বা ভুলে বন্ধ করে ফিরলে হলুদ ঘর আসে: "আধা-তোলা মেমো আছে — Nটা ওষুধ · ৳X" → "চালিয়ে যান" / "বাদ দিন"। সেভ হলে মুছে যায়।
6. **সেভের পরে কাজের কার্ড** (আগে সরাসরি স্টক পাতায় যেত): কী কী উঠল, মোট টাকা। কোনো ক্রেতা এই ওষুধের জন্য অপেক্ষায় থাকলে তাঁদের নাম, "ফোন করুন" আর "বিক্রি করুন" (POS-এ ওষুধ আর পরিমাণ ভরা, উপরে "X চেয়েছিলেন — ওষুধ")। তারপর "আরেকটা মেমো তুলুন" বা "স্টক দেখুন"। এখানে কোনো SMS যায় না, দোকানদার নিজে ফোন করেন।
7. **কম্পিউটারের কি-বোর্ড:** `/` চাপলে ওষুধ খোঁজার ঘর, `Ctrl+S` চাপলে সেভ (কোনো বাধা না থাকলে)।
- **নেওয়া হয়নি, কারণসহ:**
  - আলাদা "চেকআউট" ধাপ: মোটের ঘর তো একই পাতায় আছে।
  - প্রতি লাইনে লাভের % কলাম: কেনার সময় দরকার নেই, আর দাম বাড়লে উপরের চিহ্নই যথেষ্ট।
  - কেনা দর থেকে বিক্রির দাম নিজে বসানো: বাংলাদেশে বিক্রি হয় বাক্সে ছাপা MRP-তে।
  - সাপ্লায়ারকে SMS / WhatsApp-এ রসিদ পাঠানো: সাপ্লায়ার মেমো নিজেই দেন।
  - ভয়েসে লাইন তোলা: মেমোর ছবিই দ্রুত।
  - বারকোড ক্যামেরা: খোঁজার ঘরে বারকোড আগে থেকেই চলে।
- **যাচাই (২০ নভেম্বর, ফোন ৩৭৫px + ৮০০px):**
  - ফর্মে "বক্স · ১২টা / স্ট্রিপ · ৩টা" দেখাল, কার্সর পরিমাণে গেল। নতুন MRP ৬০০ মোটে উঠল।
  - একই ওষুধ আবার যোগ করতে চাইলে প্রশ্ন এল। "আগের লাইনটা খুলুন" আগের লাইনই খুলল।
  - POS-এ গিয়ে ফিরে এলে আধা-তোলা মেমোর ঘর এল, "চালিয়ে যান" সব লাইন ফিরিয়ে দিল।
  - সেভের পর কার্ডে Abdul Karim (জরুরি, ৬ ট্যাবলেট) আর Walk-in দেখাল। "বিক্রি করুন" চাপতেই POS খুলল Azithrocin সহ, উপরে "Abdul Karim চেয়েছিলেন — Azithrocin 500"।
  - Napa 500 দর ১২০ (গতবার ১০২) → "↑ ৳১৮ বেশি"। `/` চাপলে খোঁজার ঘর, Ctrl+S চাপলে সেভ হয়ে কার্ড এল।
  - নতুন ব্যাচ নতুন MRP-তে উঠল, দামের ইতিহাসে নোট আছে।
  - পরীক্ষার ডেটা ব্যাকআপ থেকে ফেরানো হয়েছে। Build পাস।

## আপডেট ২০২৬-১১-২৭ (মালিক হয়ে যাচাইয়ের পর)
- শব্দ: সাপ্লায়ারকে দিতে হবে = "দেনা" (মাল কেনা, কেনার খাতা, সাপ্লায়ারের পাতা — একই)।
- টাকা: "পুরো / কিছু দিলাম" বাছলেই "দিলাম:" চিপ (ক্যাশ নিজে বাছা · অ্যাকাউন্টগুলো · মালিকের পকেট)।
- সেভের পপআপ: স্টকে কী উঠলো + প্রতি সাপ্লায়ার কত দিলাম, কোথা থেকে, এখন মোট দেনা।
- নাম: শক্তি একবার (`strengthOf`, lib/names.js)।
- কেনার খাতার টেবিল: বিল (নম্বর + তারিখ + কয়টা ওষুধ) · সাপ্লায়ার (+ মেমো নং) · মোট · দিয়েছি · দেনা · অবস্থা · কাজ।

## ২০২৬-১১-২৮ — টাকা বিলে বসে
সাপ্লায়ারকে দেওয়া টাকা আর ফেরত বিলের দেনা কমায় — নিয়ম `billDues.js` (বিলের নামে আগে, বাকিটা পুরোনো বিল আগে); বিল থেকে "টাকা দিন" এই পাতাতেই, চিপ "এই বিল"; ড্রয়ারে কবে কত দেওয়া আর শোধের দিন (মেমোর তারিখ, নইলে সাপ্লায়ারের ক্রেডিট দিন)। Backend: [changes-2026-11-28.md](../backend/changes-2026-11-28.md) §BILL-১।
