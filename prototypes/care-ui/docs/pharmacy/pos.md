# POS / নতুন বিক্রি — Point of Sale
**Portal:** Pharmacy · **Menu:** বিক্রি → নতুন বিক্রি (+ bottom-nav centre "বিক্রি", topbar primary) · **Routes:** `/pharmacy/pos` (full screen, outside the AppShell) · **Who:** owner, co_owner, general_manager, branch_manager, manager, pharmacist, cashier, sales_staff (`SELLERS`) · **Plan/add-on:** all plans; AI Rx scan = add-on `ai_scan`; "রোগীর সমস্যা? (AI)" = add-on `ai_care`; Rx Code/QR + Quotations = Pro · **MVP phase:** 1 (core sale, hold, barcode, payment, receipt, Rx reference); 2 (AI Rx scan, Rx code/QR, offline sale, out-of-stock → nearby, quotations)

## 1. What it does
The fastest daily screen: a cashier finds a medicine (search, barcode, `3*napa`, fast-mover tile, Rx, held bill, quotation, Care Desk), picks unit + qty, and takes the money. The system does unit conversion, stock check, FEFO batch, expiry, price, discount caps, cost/profit and the DGDA dispensing row. Walk-in cash sale of 2 items = scan, scan, Pay. Receipt SMS/print, refill reminder, loyalty and analytics happen **after** the sale (queued). Cashier login lands here; the register must be open to sell.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| POS page (desktop ≥1024: left search/results/fast movers, right cart+pay; mobile: list + sticky "৫টা · ৳৬৩.১০ — Pay" bar) | Build the cart | F2 search · Enter adds top result |
| Top strip | Register status, cash in drawer (`counterSummary`), today's total, held count, net status (`pos-net`) | Open register / sync |
| "বেশি বিক্রি হয়" tiles | Top ~20 of this shop by invoices in last 30 days, controlled drugs excluded (`fastMovers`) | Tap = add in preferred unit; badge "২ ✓" |
| Add dialog "কার্টে যোগ করুন" (Modal; phone sheet) — `pos/AddDialog.jsx` | Unit chips, qty −/+, available in unit, FEFO preview, warnings | Enter = add. **Easy mode** opens on every add; **fast mode** only when `addReasons()` returns something (Rx/controlled, over stock, low stock, nearest batch ≤30 days) |
| Cart line + row expander — `pos/CartLine.jsx` | Unit chips, qty, line total, batch plan, rack, line discount/price | Popover "% ছাড় / দাম" |
| Line discount / price popover — `pos/Approvals.jsx` | % / ৳ / দাম বদল (≤ MRP); chips above item safe max disabled | Save; over cap → "অনুমোদন লাগবে" |
| Bill discount (F6) | % / ৳ / final payable; quick 5/10/15/Custom | Apply |
| Customer picker (F4) — `P1_CustomerPicker.jsx` | Phone/name search, due, limit, default discount, quick add, "আগের মতো দিন" | Choose → default discount auto-applies |
| Barcode scan (Modal) — `P1_BarcodeScan.jsx` | Camera scan; unknown code → "নতুন বারকোড লিংক করুন" | Link code → medicine + unit |
| Rx Code / QR / phone+OTP (Modal) — `P1_RxGate.jsx` `RxCodeSheet` | Pull a doctor's digital Rx (only if patient granted access) | Unfilled items → cart |
| Rx reference form — `P1_RxGate.jsx` `RxRefForm` | Required before paying for Rx-only/controlled lines: linked Rx or paper Rx (prescriber, reg no, patient); controlled also pharmacist confirm | Save reference |
| AI Rx scan review (Modal) — `pos/RxScanReview.jsx` | Photo → each line: AI read, matched medicine, confidence colour, stock, price, rack, qty from dose | "উপলব্ধগুলো কার্টে দিন" |
| Out of stock sheet — `flows/OutOfStock.jsx` (`useOutOfStock`) | One tap when stock = 0: need type → nearby pharmacies (list/map) / suppliers / restock | আনিয়ে নিন / কাস্টমারকে পাঠান / কল |
| Substitution | Same generic + strength in stock, sorted by price (`findSubstitutes`) | Pharmacist confirms; line keeps `subFor` |
| Hold (F8) / Held menu | Park cart with note → token #10x; list of held bills | Resume |
| Payment panel — `pos/PayPanel.jsx` (inline desktop, sheet on phone) | Cash (quick notes ঠিক টাকা/৳১০০/৳৫০০/৳১০০০, big change), bKash/Nagad/Rocket/Card, বাকি, ভাগ (split) | টাকা নিন (F9) / Pay & print (F10) |
| Manager PIN (PinModal) | Over-cap discount, below cost, price override, credit over limit | Approve with reason |
| Receipt — `pos/Receipt.jsx` | 58/80 mm thermal, SMS, refill prompt (`P1_AfterSale.jsx`) | Print / SMS / নতুন বিল |
| Register prompt | Register closed → open with opening cash | ক্যাশ ড্রয়ার খুলুন |
| POS ⋯ menu | Easy/fast mode (`pos-mode`), beep/vibrate/images prefs, demo "নেট বন্ধ" switch (`pos-net-toggle`) | Toggle |
| "রোগীর সমস্যা? (AI)" (`pos-care`) | Entry to Care Desk (ai_care); locked + upgrade otherwise | Open Care Desk |

## 3. User flows
**A. Walk-in cash sale (cashier)**
1. Cashier logs in → lands on POS. If no open register session → register prompt (opening cash).
2. Scans barcode (pack barcode picks that unit; medicine-only barcode → preferred unit; repeat scan = +1) or types `Napa → Enter → 20 → Enter` / `3*napa`.
3. Server-backed search returns medicine + sellable stock + nearest expiry + rack.
4. Line added in preferred unit (`posUnit`, default Strip); FEFO plan shown in the expander.
5. F9 → payment defaults to Cash with exact amount → Enter. 6. Server completes the sale; receipt shows; cart clears; focus returns to search.

**B. Credit sale to a regular customer**
1. F4 → phone → customer card shows due, limit, default discount, last purchase ("আগের মতো দিন" fills last lines).
2. Pay → বাকি (or part cash). If `due + dueLeft > limit` → blocker `credit_limit` → user with `credit_limit` permission approves, else Manager PIN with reason. 3. Sale completes; customer ledger + due updated.

**C. Rx-only / controlled line**
1. Line with `rx` or `controlled` → warning chip. 2. At Pay: no Rx reference → RxRefForm (linked Rx code or paper Rx: prescriber, BMDC reg no, patient name/phone). Controlled also needs pharmacist confirm and ≤ `CONTROLLED_MAX_BASE` (30 base units) per sale. 3. Sale writes one dispensing-register row per Rx/controlled line.

**D. Digital Rx code / QR / phone+OTP**
1. "Rx Code / QR" → enter code or scan QR, or phone → OTP (patient consent). 2. If the pharmacy has no access grant → "অনুমতি নেই" → go to Rx Inbox to request. 3. Allowed → only unfilled items load into cart (`rxToPos` → `posDraft {lines, rxId, caseId}`); prescribed vs sold kept separate. 4. Out-of-stock item → substitutes (pharmacist confirms) or out-of-stock flow.

**E. AI Rx scan (add-on `ai_scan`)**
1. Photo → AI returns lines (text read, candidates with confidence). 2. Review: ≥95 green, 75–94 amber with alternatives, <75 red manual pick; handwriting snippet with [ঠিক আছে] [নিজে খুঁজুন] [পড়া যাচ্ছে না]. 3. Qty from dose (`perDayOf` × days → `splitToUnits`: 15 Tablet → 1 Strip + 5 Tablet). 4. "উপলব্ধগুলো কার্টে দিন" → only matched + in-stock lines; Rx-only lines still need pharmacist confirm.

**F. Discount over cap**
1. Cashier applies 14% (cap 5%). 2. Pay → "সীমার বেশি ছাড়" → PinModal: manager enters PIN + reason. 3. Override row stored, linked to invoice; sale completes.

**G. Hold / resume** — F8 → note → token #10x; cart cleared. Later: Held menu or `/pharmacy/held` → resume (see held-sales.md).

**H. Out of stock (stock 0)** — tap the medicine → OutOfStock sheet in ONE tap (no add sheet): need type কাস্টমার অপেক্ষায় / আজই লাগবে / সাধারণ → request recorded (`addRequest` reason `out_of_stock`) → for "অপেক্ষায়" nearby pharmacies (respecting their sharing level) with আনিয়ে নিন / কাস্টমারকে পাঠান / কল.

**I. Offline sale (phase 2)**
1. Net drops (browser offline or demo switch) → banner "নেট নেই — বিক্রি চলছে, নেট এলে মিলবে". 2. Invoice number from the device range `C1-OFF-0001…`; known customers' due limit capped at `OFFLINE_DUE_LIMIT` (৳500); SMS queued. 3. Sale saved locally (`pendingSync`). 4. Net back → queue uploads in batches of 3; server validates; lines sold beyond server stock → owner alert "স্টক মেলান" (`sales_stockAlerts`) + audit. 5. Day close blocked while the queue is not empty.

**J. From another screen** — Care Desk (OTC lines + `caseId` + service lines visit fee/care fee), Rx Inbox, quotation, exchange (credit from return), search "বিক্রি করুন" → all arrive as a POS draft; banner says where it came from; prices/stock re-checked.

**K. Quotations (Pro)** — `/pharmacy/quotations`: build lines for a phone/WhatsApp customer, send SMS (`quote` template), validity date; "বিক্রি করুন" opens it as a POS draft (prices & stock re-checked); on sale the quote becomes `converted` with `invoice_id`; past `valid_till` shows expired.

## 4. Business rules
- **Prescription asked once, not on every add (2026-11-14):** Rx-only medicine goes straight into the cart (purple "প্রেসক্রিপশন" tag). The cart shows one strip "N টা প্রেসক্রিপশনের ওষুধ — প্রেসক্রিপশন?" with [কোড / QR] · [কাগজের প্রেসক্রিপশন] (open the form on that tab) and the no-prescription reason chips (one tap, when `pos.rxSkip` is on and no controlled line). After a choice it collapses to one line ("প্রেসক্রিপশন ছাড়া — <reason> · বদলাতে চাপুন" or the Rx summary). Pressing pay with nothing chosen opens the form once. Controlled drugs still open the form when added. Bills loaded from the patient popup (F3), AI Rx scan or Care Desk already carry the prescription and are never asked. Setting Settings → POS → "প্রেসক্রিপশন কখন জিজ্ঞেস করবে" (`pos.rxAsk`): টাকা নেওয়ার সময়, একবারে (default) · প্রতিটা ওষুধ যোগের সময় (old behaviour) · জিজ্ঞেস করবে না (register row "প্রেসক্রিপশন জানানো হয়নি"; controlled still asked).
- **Receipt in three parts:** medicine lines + MRP/discount/rounding; "ফার্মেসির সেবা" (own fees); "ডাক্তারের ফি (ডাক্তারকে যাবে)" — then one total and payment. Discount never touches the service or doctor lines. Reprints read `sale.services` the same way.
- **Prescription-only without a prescription (2026-11-14):** the Rx reference form has "প্রেসক্রিপশন নেই? কারণ বেছে দিন" — one tap reason (প্রেসক্রিপশন আনেননি · নিয়মিত খান — আগের প্রেসক্রিপশন · ডাক্তার ফোনে বলেছেন · জরুরি — পরে দেখাবেন) → "প্রেসক্রিপশন ছাড়া যোগ করুন". Patient name/phone optional. Never offered for controlled drugs (they always need the Rx + pharmacist confirmation). Antibiotics show the legal warning and are flagged to the owner. Shop setting Settings → POS → "প্রেসক্রিপশন ছাড়া বিক্রি (কারণসহ)" (`pos.rxSkip`, default on) — off = Rx-only always needs a prescription. The reason applies to the Rx-only lines of that bill.
- **Buying an already-taken medicine again:** fully taken lines stay unticked (grey, "সব নেওয়া হয়ে গেছে — আবার নিলে টিক দিন") but CAN be ticked; quantity then works on one full course (৩ দিন / ৭ দিন / আবার পুরো কোর্স / নিজে). It is an ordinary sale — it does not count against the prescription. Rx-only medicine needs the pharmacist tick "আবার দিচ্ছেন — ডাক্তারের পরামর্শ অনুযায়ী"; antibiotics also show "নতুন প্রেসক্রিপশন ছাড়া আবার দেওয়া ঠিক নয়" (DGDA rule). The add button stays blocked until that tick.
- **Prescription pick list before the cart (`pos/RxPickBlock.jsx`):** nothing from a prescription goes straight to the cart. The popup shows the full Rx (doctor + BMDC, date, problem/diagnosis; "বিস্তারিত" = advice, tests, follow-up and who gave what before) and every medicine: tick (take now or not), dose line, needed · already taken (grey, never ticked) · left · stock, and "কত দিনের" chips ৩ দিন / ৭ দিন / পুরো বাকি / নিজে (quantity = total ÷ Rx days × chosen days, capped at what is left). Quick picks: সব বাকি নেবেন · সব ৭ দিনের · কিছুই না. Sticky footer: "N টা ওষুধ বাছা · ৳X (পুরো বাকি ৳Y)" → "বাছা ওষুধ কার্টে দিন". Short stock choices stay per line. Unticked / partly taken medicine stays open on the Rx.
- **Patient pre-pick:** if the patient chose "পুরো নেব / ৭ দিনের / ৩ দিনের / এবার নেব না" in the app (`rx.patientPick`), the popup opens with those ticks and days set and a "রোগী অ্যাপে বেছে রেখেছেন" badge; the counter can still change them. Pickup orders and the patient's own list use the same idea (`PickLines`: tick + quantity − / + with price) before the cart.
- **One door for the patient — "রোগী — QR / ফোন / কোড" (F3, `pos/PatientLookup.jsx`):** one box takes the patient app QR / NK ID (= consent), an Rx code (= consent for that Rx), or a phone number (consent by OTP or a tap in the patient app; family members sharing the phone are chips). Then one screen shows: open prescriptions (only what is still left), the patient's "রেখে দিন" pickup orders for this shop, and the patient's own medicine list. One tap → cart (via `sendToPos`, Rx keeps `rxId` so the sale records dispensing). Name-only search is never offered.
- **Short stock is decided per Rx line before the cart:** enough → ✓; some → "যা আছে তা দিন" (default; the rest stays open on the Rx and goes to চাওয়া ওষুধ); none → "আনিয়ে দেব" (default; request with patient phone → today's order → SMS when it arrives), "বিকল্প: <same generic + strength in stock>" (needs the pharmacist tick "ফার্মাসিস্ট দেখেছেন … রোগী রাজি", recorded as `subFor` on the Rx log; antibiotic / Rx-only shows "ডাক্তারকে জানানো ভালো"), "কাছে খুঁজুন" (out-of-stock flow), "বাদ". Never a silent substitute.
- **Profit is hidden on the counter by default** (screen faces the customer). Users with `view_cost` see a grey "👁 লাভ" button; tap to show/hide; the choice is remembered on that device only.
- **Fast-mover tiles keep one order all day:** ranking uses the last 30 days up to yesterday (`pos/logic.js fastMovers`), so today's sales never move a tile under the cashier's thumb. Order refreshes the next day.
- **Customer by keyboard (F4):** type phone → Enter picks the top match, or opens "নতুন কাস্টমার" with that number when nobody matches → type name → Enter saves and selects. No mouse needed.
- **Refill reminder prompt only for long-term medicine:** chronic group (Diabetes, Cardiac, Respiratory, Neuro/Psychiatric, Gastric) bought for ≥14 base units, or an Rx item with ≥14 days. A one-strip gastric sale shows no prompt.
- **Drawer left open from an earlier day:** the header chip turns amber "DD/MM-এর দিনশেষ বাকি" and links to Day close. Selling is not blocked (shop must keep running); the real build should also block a second day's close mixing.
- **Units & conversion:** stock is in base units; `base_qty = qty × pack[unit].base`. Only units in `medicine.sell` are sellable; qty is an integer ≥1 (tablets never fractional); changing unit resets qty to 1. Lines from Rx/held/quote with a non-sellable unit are converted up (`toCart`: ceil to the smallest sellable unit).
- **Stock check:** `available = sellable stock − qty already in cart for the same medicine`. Sellable = batches with `qty > 0`, not expired, not quarantined. Block when over available unless Settings `pos.negativeStock` is on (owner setting, risky, audited).
- **FEFO allocation (server):** earliest expiry first, may split across batches; expired never sellable (`inventory.blockExpiredSale`, default on); batch change away from FEFO only with permission `batch_change` (audit). Near-expiry (≤30 days) hint "আগে বিক্রি করুন"; sell-first batches (`stk_sellFirst`) may carry a pre-approved discount.
- **Price:** MRP per base unit is the default; price override only ≤ MRP and needs `price_override` (else Manager PIN); reason audited.
- **Discount maths (`priceCart`):** line discount (% or price) first; bill discount (% / ৳ / final payable) then spread across lines limited by each item's **safe max** (`medicine.max_disc`) unless "unlock" was approved (then pro-rata). `effectivePct = totalDisc / gross`.
- **Discount caps:** role cap from Settings → POS: Owner ∞, Cashier `cashierCapPct` (5), all other roles `discountCapPct` (10); the cap is raised to the customer's default discount and to an approved override. Over cap → needs `discount_cap` permission or Manager PIN + reason (`discount_overrides` row). Item safe max exceeded → "unlock" (same approval).
- **Minimum margin / below cost:** any line with `net < base_qty × WAC cost` = below-cost sale → needs `below_cost` (only Owner/Co-owner by default) or PIN. Audit "Below-cost sale".
- **Rounding:** payable rounded to Settings `pos.roundTo` (e.g. ৳1) after discounts; `round_off` stored on the invoice and added to profit. Service lines are added **after** rounding.
- **Service lines** (doctor visit fee "ডাক্তার ভিজিট ফি — Dr X", care fee "পরামর্শ সেবা ফি"): non-stock, never discounted, not medicine profit. The visit fee is money collected **for the doctor** (liability/settlement), the care fee is pharmacy income (category সেবা ফি). Care fee waivable per case with a reason (logged).
- **Payment (`calcPayment`):** Cash default with exact amount; change = tendered − payable; due left = payable − tendered. Blockers: walk-in can't take due (`walkin_due`); Settings `payments.Due` off (`due_off`); over credit limit without approval (`credit_limit`); split change only from the Cash part (`split_cash`); empty split. Enabled methods come from Settings → Payments.
- **Credit limit:** `projected = customer.due + due_left > customer.credit_limit` → `credit_limit` permission or PIN; approval note stored on the sale. Offline: limit = min(limit, ৳500).
- **Rx rules:** Rx-only line needs a prescription reference (linked Rx id/code or paper Rx with prescriber + reg no). Controlled: reference + pharmacist confirm + max 30 base units per sale without special approval + register row. AI never sells, never invents a medicine (catalog matches only), never states stock/price. Substitution only same generic + strength, pharmacist confirms, never silent; stored as `sub_for_medicine_id` + audit "Substitution".
- **Register must be open** (open `register_sessions` row for this outlet/counter) to complete a sale.
- **Idempotency:** client sends `client_uuid`; a double tap/Enter must not create two invoices (prototype guards for 1.2 s).
- **Invoice is immutable** after completion — corrections only via Return/Exchange or Void.
- **Hold:** several held at once; `pos.holdLimit` (5) per counter (not enforced in prototype).
- Warnings only when relevant (near expiry, low stock, Rx, controlled). Shortcuts: F2 search · F4 customer · F6 discount · F8 hold · F9 pay · F10 pay & print · Esc close · Alt+1/2/3 unit · +/− qty.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `sales` | id, pharmacy_id, outlet_id, register_session_id, invoice_no (`INV-…` / `C1-OFF-0001`), client_uuid (unique per tenant), customer_id (null = walk-in), customer_name_snapshot, cashier_user_id, role_snapshot, method (`Cash`/`bKash`/`Nagad`/`Rocket`/`Card`/`Due`/`Split`), gross, discount_total, round_off, exchange_credit, total, paid, change_given, due_amount, cogs_total, profit, rx_id, rx_ref_kind, rx_code, prescriber, prescriber_reg, case_id, quote_id, exchange_return_id, override_id, credit_approval_note, note, status (`completed`/`voided`), voided_at/by/reason, offline_device_id, pending_sync, synced_at, sold_at | idx (pharmacy_id, outlet_id, sold_at), (customer_id), (status); no soft delete (void instead) |
| `sale_lines` | id, sale_id, medicine_id, unit, qty, base_qty, mrp_per_base, price_override, disc_pct, item_discount, cart_discount, net_amount, unit_cost (WAC snapshot), cost_amount, sub_for_medicine_id, returned_base_qty | `returned_base_qty` updated by returns |
| `sale_line_batches` | sale_line_id, batch_id, base_qty, unit_cost | FEFO allocation result; used by return/void to put stock back to the same batch |
| `sale_payments` | sale_id, method, amount, money_account_id, reference (MFS trx id) | split rows; Cash part net of change |
| `sale_services` | sale_id, kind (`doctor_visit`/`care_fee`), label, amount, appointment_id, case_id | non-stock lines |
| `discount_overrides` | id, sale_id, kinds json (`discount`,`item_max`,`below_cost`,`price_override`,`credit_limit`,`void`), role, cashier_user_id, approver_user_id, reason, discount_pct, cap_pct, amount | prototype `sales_overrides` |
| `held_sales`, `held_sale_lines` | see held-sales.md | |
| `dispensing_register_entries` | see registers.md | written in the sale transaction |
| `barcode_links` | pharmacy_id, code (unique per tenant), medicine_id, unit, linked_by, linked_at | merges `sales_barcodeLinks` + `stk_barcodeLinks`; global EANs live on the master (`medicine_barcodes`) |
| `pos_preferences` | user_id (or device_id), beep, vibrate, images | `sales_posPrefs`; add mode lives on `staff_members.pos_mode` |
| `pos_devices` | id, pharmacy_id, outlet_id, counter_code (`C1`), offline_seq, last_sync_at | offline invoice ranges |
| `offline_sync_batches` / `stock_alerts` | stock_alerts: id, sale_id, medicine_id, short_base_qty, status (`open`/`done`), resolved_at | `sales_stockAlerts` |
| `quotes`, `quote_lines` | id, pharmacy_id, customer_id, name, phone, source (`phone`/`whatsapp`/`counter`), discount_pct, total, valid_till, note, status (`draft`/`sent`/`converted`/`expired`), invoice_id; lines: medicine_id, unit, qty | `sales_quotes` |
| `refill_reminders`, `sms_messages` | see customers-dues-loyalty.md | queued after sale |

Relations: sale → lines → line_batches → batches; sale → payments → money_accounts; sale → customer; sale → prescription / care_case / quote; sale ↔ stock_movements (type `Sale`, ref sale).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/pos/bootstrap` | outlet_id | register session, enabled methods, caps, settings.pos, fast movers, held count, prefs | `sell` (SELLERS) |
| GET | `/api/v1/pharmacy/pos/search?q=&limit=` | q (supports `3*napa`, Bangla, aliases) | medicines + sellable stock + nearest expiry + rack + preferred unit | sell |
| GET | `/api/v1/pharmacy/barcodes/{code}` | — | `{medicine_id, unit}` or 404 | sell |
| POST | `/api/v1/pharmacy/barcodes` | code, medicine_id, unit | link (`sales_linkBarcode`) | sell (audit) |
| POST | `/api/v1/pharmacy/sales/quote-price` | lines, discount, customer_id | priced cart (server preview of `priceCart` + caps + blockers) | sell |
| POST | `/api/v1/pharmacy/sales` | client_uuid, outlet_id, customer_id, lines[{medicine_id, unit, qty, price?, disc_pct?, batch_id?, sub_for?}], discount{mode,value}, payments[{method, amount, reference}], services[], rx_ref{kind, rx_id, rx_code, prescriber, prescriber_reg, patient_name, patient_phone, pharmacist_confirmed}, case_id, quote_id, exchange_return_id, override_token, credit_approval_token, note, offline{device_id, invoice_no, sold_at} | SaleResource (invoice_no, totals, change, due, receipt data) | sell + policy checks (`completeSale` + `annotateSale` + `sales_recordDispensing`) |
| POST | `/api/v1/pharmacy/pos/overrides` | kinds, reason, approver_pin or approver session, amount, discount_pct | override_token (short TTL, single use) | approver must hold the permission (`recordDiscountOverride`) |
| POST | `/api/v1/pharmacy/held-sales` … | see held-sales.md | | |
| GET | `/api/v1/pharmacy/prescriptions/lookup?code=` / POST `/prescriptions/otp` + `/prescriptions/otp/verify` | code / phone, otp | rx (unfilled items) + allowed | sell (Pro) |
| POST | `/api/v1/pharmacy/rx-scans` | image (multipart) | scan_id, lines[{text, candidates[{medicine_id, confidence}], dose, days}] | addon `ai_scan` |
| GET | `/api/v1/pharmacy/medicines/{id}/substitutes` | — | same generic+strength in stock | sell |
| POST | `/api/v1/pharmacy/requests` | medicine_id/name, qty, unit, need (`waiting`/`today`/`normal`), customer, phone | request (`addRequest`) | sell |
| GET | `/api/v1/pharmacy/network/nearby?medicine_id=` | — | nearby pharmacies per sharing level | Pro |
| POST | `/api/v1/pharmacy/pos/sync` | device_id, items[] (sales + sms) | per item: ok / conflict / oversold | sell (`sales_syncBatch`) |
| POST | `/api/v1/pharmacy/pos/devices/{id}/offline-range` | count | reserved invoice numbers | sell |
| PATCH | `/api/v1/pharmacy/pos/preferences` | beep, vibrate, images | prefs | self |
| CRUD | `/api/v1/pharmacy/quotes` (+ `POST /quotes/{id}/send`, `POST /quotes/{id}/convert`) | quote | QuoteResource | Pro, CLINICAL |

## 7. Backend responsibilities (not visible on screen)
- **Single source of truth:** the client total is a preview; `SaleService::complete()` re-prices with `PricingService` (same algorithm as `priceCart`), re-checks caps/blockers, and rejects with 422 + blocker code (`credit_limit`, `over_cap`, `below_cost`, `rx_required`, `controlled_limit`, `register_closed`, `stock_short`) if the request doesn't match.
- **Transaction & locks:** one DB transaction: lock register session (`FOR UPDATE`), lock batches of the medicines in the cart (`SELECT … FOR UPDATE` ordered by expiry), allocate FEFO, insert sale/lines/line_batches/payments/services, insert `stock_movements` (type `Sale`), update customer ledger/due, write dispensing rows, mark override token used, mark Rx items dispensed (per item, not whole Rx), link quote/case. Commit, then dispatch events.
- **WAC:** `unit_cost` = medicine's current weighted average cost at sale time (snapshot); `cost_amount = base_qty × unit_cost`; `profit = total − services − cogs` (incl. round-off). WAC itself is updated only on stock-in (purchase/GRN/opening) — see purchase.md.
- **Permission checks (policies):** `SalePolicy@create` (role in SELLERS + outlet in scope), `PosOverridePolicy` (approver has `discount_cap`/`below_cost`/`price_override`/`credit_limit`), `batch_change`, plan/add-on middleware for Rx code (Pro), `ai_scan`, `ai_care`. Manager PIN verified server-side (hashed PIN per approver, rate limited, lockout after 5 tries).
- **Offline sync:** accept a sale with `offline.invoice_no` from the device's reserved range; idempotent by client_uuid; allocate FEFO at sync time; if stock is short, still record the sale (it happened), allow negative on the affected batch-less bucket, create `stock_alerts` + notify owner + audit "Offline oversell". SMS queued offline are sent at sync.
- **Jobs (queue `sms`):** `SendReceiptSms` (template `receipt`), `ScheduleRefillReminders` (from refill prompt; remind = days supply − 2), `SendQuoteSms`. Queue `default`: `AccruePoints` (loyalty earn), `UpdateFastMovers` (nightly per outlet), `UpdateLastSold`. Queue `reports`: `AggregateDailySales` (increment daily summary on SaleCompleted).
- **Events → listeners:** `SaleCompleted` → receipt SMS (if requested), loyalty, daily summary, `stk_lastSold`, Care Case timeline "বিক্রি হয়েছে INV-…" + status `dispensed`/`closed`/follow-up, appointment marked PAID for visit-fee lines, quote `converted`; `StockOversold` → owner notification "স্টক মেলান"; `LowStockReached` (after allocation) → notification; `BarcodeLinked`.
- **Audit:** Discount above cap, Discount above item max, Below-cost sale, Price override, Credit limit override, Substitution, Batch change, Negative-stock sale, Barcode linked, Offline oversell.
- **Caching:** search index per tenant (catalog + aliases + sound keys) cached, stock read live; fast movers cached per outlet (nightly + on demand); settings cached per tenant, busted on update.

## 8. Integrations with other modules
- **Stock / batches / movements** (stock.md, stock-movements-adjust.md): FEFO allocation, `Sale` movements, quarantine excluded.
- **Customers** (customers-dues-loyalty.md): due ledger, default discount, credit limit, loyalty code as discount.
- **Register / day close** (day-close-register.md): sale linked to open session; cash expected.
- **Rx Inbox / Care Desk** (rx-inbox-scan.md, care-desk.md): `posDraft {rxId, caseId, services}`; sale closes case / marks Rx dispensed.
- **Registers** (registers.md): dispensing rows for Rx/controlled lines.
- **Requests / Stock Network** (requests-lost-demand.md, stock-network.md): out-of-stock flow.
- **Returns** (returns-exchange.md): exchange credit enters POS as `exchange_return_id` + credit.
- **Finance** (finance.md): payments post to money accounts; MFS charges; care fee income.
- **Settings** (settings.md): caps, round, negative stock, methods, invoice layout.

## 9. Edge cases
- Two counters sell the last strip at the same time → row lock; second gets 422 `stock_short` with current available; UI refreshes the line.
- Expired batch reached during allocation → skipped; if nothing else → `stock_short`.
- Part payment + walk-in → blocked; ask for customer.
- Split with more than payable → change only from Cash.
- Price edited after a held/quote → re-priced at resume/convert; banner "দাম ও স্টক আবার দেখে নিন".
- Medicine removed from catalog while in a held cart → line dropped with "missing" banner.
- Register closed by another user mid-sale → `register_closed` → prompt to open.
- Offline: due limit ৳500; overrides need a PIN verified offline (cached hashed PINs) — see open question.
- Rx partially sold → only sold items marked dispensed; remaining stay "unfilled".
- Controlled qty above 30 base units → blocked (special approval flow not designed).
- Receipt SMS without a valid 11-digit phone → skipped with hint.

## 10. Open questions
- Offline POS scope: POS_BRIEF says "Offline selling: শীঘ্রই (show connection status only)" but the prototype implements full offline sale + queue + oversell alerts, and Settings → নেট ছাড়া বিক্রি says "due sales and discount override are off offline" while code allows due (≤৳500) and PIN overrides. Decide which.
- Manager PIN: per-approver PIN vs OTP to owner's phone (audit sample says "Owner OTP")? Demo uses a single `1234`.
- Hold limit (`pos.holdLimit` = 5) — enforce or drop?
- VAT: Settings has VAT on/inclusive 5% but POS never computes VAT; exclusive VAT would change payable. Show VAT line on receipt only, or compute?
- Controlled drug over 30 base units — what "special approval" means.
- Should `inventory.fefo` = off allow manual batch pick for everyone?
- Minimum-margin rule: only "below WAC cost" exists; a configurable minimum margin % is mentioned in the brief but not designed.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Pos.jsx`, `pos/logic.js` (`priceCart`, `calcPayment`, `BLOCKER_TEXT`, `quickCash`, `fefoPlan`, `addReasons`, `fastMovers`, `lastPurchase`, `counterSummary`, `splitToUnits`, `perDayOf`, `parseQuery`, `toCart`), `pos/AddDialog.jsx`, `pos/CartLine.jsx`, `pos/PayPanel.jsx`, `pos/Approvals.jsx`, `pos/Receipt.jsx`, `pos/RxScanReview.jsx`, `pos/MedCard.jsx`, `P1_counter.js` (`useCounter`, `roleCap`, `findSubstitutes`, `lookupBarcode`, `roundAmount`), `P1_RxGate.jsx`, `P1_BarcodeScan.jsx`, `P1_CustomerPicker.jsx`, `P1_AfterSale.jsx`, `flows/OutOfStock.jsx`, `Quotations.jsx`.
- Actions: `completeSale`, `deductFefo` (store.jsx); `holdSale`, `resumeHeldSale`, `recordDiscountOverride`, `annotateSale`, `sales_recordDispensing`, `sales_audit`, `sales_addCustomer`, `sales_linkBarcode`, `sales_sendSms`, `sales_addRefills`, `sales_nextOfflineId`, `sales_queueSale`, `sales_syncBatch`, `sales_setOffline`, `sales_setNetDown`, `sales_setPosPrefs`, `sales_saveQuote`, `sales_setQuoteStatus` (pharmacySales.js); `rxToPos` (shared.js); `pcMarkApptPaid`, `pcCaseSold`, `pcWaiveCareFee` (pharmacyCare.js); `addRequest` (store.jsx).
- Constants: `CONTROLLED_MAX_BASE` 30, `OFFLINE_DUE_LIMIT` 500, `OFFLINE_COUNTER` 'C1', `COUNTER_METHODS`, `SMS_TEMPLATES`, `MANAGER_PIN` (demo).
- data-tour: `pos-search`, `pos-add`, `pos-add-confirm`, `pos-cart`, `pos-customer`, `pos-pay-open`, `pos-pay`, `pos-methods`, `pos-receipt`, `pos-service-line`, `pos-care`, `pos-mode`, `pos-net`, `pos-net-toggle`, `oos-why`.
- Demo data: medicines 1–16 (Napa 500 id 1, Azithrocin 8 out of stock → Zimax 15 substitute, Rivotril 16 controlled, Monas 7 near expiry), barcodes `8941100500115` (Napa Box) etc., customers 0 (walk-in) – 5 (Md. Selim over limit), held `HLD-501` token 101, quotes `QT-31/30/27`.

- **Outlet (2026-11-14):** POS sells from the outlet being worked in (its own batches and drawer); the header shows the outlet name (chip on phone / tablet). In the owner's "সব আউটলেট" view POS asks which outlet; a warehouse is sent to transfers (OutletGate). See cross/tenancy-multi-outlet §12.

## আপডেট ২০২৬-১১-১৪ — সেশন-নোট অডিট থেকে

- **কীভাবে খাবেন স্লিপ (`DoseSlip`, P1_AfterSale.jsx):** বিক্রির পর রিসিটের নিচে প্রতিটা ওষুধের ডোজ (Rx থাকলে Rx থেকে, না থাকলে স্টাফ ট্যাপ করে) — প্রিন্ট বা SMS (`sales_sendSms` kind 'dose')।
- **সতর্কতা বার (`pos/SafetyBar.jsx`):** কার্টে একই জেনেরিক দুবার, জানা ইন্টারঅ্যাকশন; কাস্টমারের ফোন অ্যাপের রোগীর সাথে মিললে অ্যালার্জি/দীর্ঘমেয়াদি রোগ/শিশু — ডাক্তারের `safetyChecks` একই ইঞ্জিন। "দেখেছি" চাপলে লুকায়; বিক্রি আটকায় না।
- **WhatsApp / SMS অর্ডার পেস্ট:** সার্চের পাশে ক্লিপবোর্ড বাটন → `VoiceSheet mode="paste"`। `parseSpoken` এখন লাইন, "1." / "-" মার্কার, "x2", "20mg" স্ট্রেংথ, "Napa 500 2 pata", "Monas 10 3" পড়ে। ওষুধ না হলে "বাদ"; কার্টে যায় শুধু ট্যাপে।

- **শিফট বদল (২০২৬-১১-১৪):** ড্রয়ার বাটনে "ড্রয়ার: নাম" দেখায়; কেউ বুঝে না নিলে বাটন হলুদ হয়ে "নাম বুঝে নেননি" দেখায়; বাটন চাপলে `/pharmacy/handover` খোলে। ড্রয়ারের টাকা এখন `drawerExpected` থেকে আসে, তাই Dashboard আর শিফট বদলের সাথে মেলে। বিস্তারিত: [shift-handover.md](shift-handover.md)।
- **মাসিক প্যাকেট (২০২৬-১১-১৪):** রিফিল কার্ডে "প্রতি মাসে লাগে? মাসিক প্যাকেট বানান" (`PacketLink`)। posDraft-এ `packetId` এলে ব্যানার দেখায়, আর বিল শেষ হলে `pk_markSold` চলে। বিস্তারিত: [monthly-packets.md](monthly-packets.md)।

- **২০২৬-১১-১৫: কম চাপে বিক্রি।**
  - ওষুধ যোগের বক্সে নিচের সংখ্যায় (১/২/৩/৫/১০) চাপ দিলেই সেই পরিমাণ সরাসরি কার্টে যায়; আলাদা করে "কার্টে যোগ করুন" চাপতে হয় না (`AddDialog`)।
  - স্টকে কম থাকলে সংখ্যায় চাপ দিলে শুধু সংখ্যাটা বসে, যাতে কম থাকার লেখাটা আগে চোখে পড়ে।
  - লাইন বদলানোর সময় আগের মতোই থাকে।
  - টাকা নেওয়ার ধাপ বদলানো হয়নি, কারণ সেখানে মোট টাকা দেখে নিশ্চিত হওয়া দরকার।

## আপডেট ২০২৬-১১-১৫: পরিষ্কার POS
- **খোঁজার সারি একটাই:** খোঁজা · মুখে বলা (🎤) · AI প্রেসক্রিপশন স্ক্যান (শুধু AI চালু ও নেট থাকলে) · "⋯ আরও"। আরও-তে: রোগী QR/ফোন/কোড (F3), রোগীর সমস্যা (AI; বন্ধ থাকলে 🔒 — মালিক চাপলে চালু করার প্রশ্ন), বারকোড স্ক্যান, WhatsApp/SMS পেস্ট; ফোনে কাস্টমার বাছা আর "আগের মতো দিন"। আগের দ্বিতীয় chip সারি নেই।
- **তাকের ব্যানার বাদ:** তাক কার্ডে আর কার্টের লাইনে আগেই দেখায়।
- **কার্টের লাইন এক সারিতে:** ইউনিট ছোট segmented (BOX · STRIP · CAP; ৪+ ইউনিট হলে ড্রপডাউন), ছোট −/+।
- **ডেস্কটপের টাকা নেওয়ার অংশ ছোট:** পেমেন্টের বোতাম ছোট, "নিলাম" ঘর আর ঠিক/৳১০০/৳৫০০ এক সারিতে, মোট ও Pay বোতাম ছোট। ফোনের checkout আগের মতো বড়।

## আপডেট ২০২৬-১১-১৫: ৩টা চেহারা আর ৫টা রঙ
- **একই বিক্রির নিয়ম, আলাদা পাতা:** কার্ড (আগের মতো), টেবিল (ওপরে ক্যাটাগরি, কার্ট টেবিলে — # · ওষুধ · ইউনিট · স্টক · পরিমাণ · দাম · মোট, নিচে বেছে নেওয়া ওষুধের দাম / শেষ কেনা / স্টক / তাক / ব্যাচ-মেয়াদ), দ্রুত তালিকা (ছবি নেই, এক লাইনে এক ওষুধ)। **২০২৬-১১-২২:** দ্রুত তালিকায় ওষুধ কার্টে উঠলে লাইনের ＋ বদলে হয় **− [পরিমাণ] ＋** — কার্টে না গিয়েই লাইন থেকে বাড়ানো / কমানো / সংখ্যা লেখা যায় (Enter = ঠিক আছে); ১ থেকে − চাপলে কার্ট থেকে বাদ (ফিরিয়ে নিন সহ)। পরিমাণ ওষুধের নিজের একক-এ (স্ট্রিপ / ট্যাবলেট …), স্টকের বেশি যায় না। `pos/TableParts.jsx` `MedRow` (`lineQty`, `onQty` → Pos `setLineQty`)। **ক্যাটাগরি সব ধরনে (২০২৬-১১-২২):** বেশি চলে · এলার্জি · গ্যাস্ট্রিক … চিপগুলো আগে শুধু টেবিলে ছিল, এখন কার্ড / টেবিল / দ্রুত তালিকা / ফোন সবখানে (খোঁজার সময় লুকায়)। দুই জায়গায় চালু / বন্ধ: **দোকানের জন্য** সেটিং → বিক্রির কাউন্টার → "ক্যাটাগরি দেখান" (`stk_settings.pos.cats`, শুরুতে চালু), আর **এই কাউন্টারের জন্য** ⋯ → বিক্রির পাতার সেটিং (`sales_posPrefs.cats`, দোকানেরটার ওপরে)। "সব কাউন্টারে একই চেহারা" চালু থাকলে দোকানেরটাই চলে, কাউন্টারের সুইচ ধূসর। বন্ধ = আবার বেশি চলে ২০টা। নিয়ম এক জায়গায়: `pos/look.jsx` `posLookOf().cats`। **কার্টে নিজে থেকে স্ক্রল (২০২৬-১১-২২):** অনেক ওষুধ হলে যেটা এইমাত্র যোগ হলো বা বাড়ল, কার্ট নিজে সেই লাইনে চলে যায় (নতুন = নিচে, আগেরটা আবার যোগ হলে ওপরে তার লাইনে)। ক্রম রসিদের মতোই থাকে — নতুনটা ওপরে তোলা হয়নি, কারণ তাহলে পর্দা আর ছাপা রসিদের ক্রম আলাদা হতো। সব ধরনে (কার্ড, টেবিল, তালিকা)। `data-cart-line` + Pos `scrollLine`। **কার্টের লাইন ছোট (২০২৬-১১-২২):** দুইটা চেষ্টা বাদ — এক সারির লাইন, আর ৩ সারিতে মেশানো। মালিক আগের ৪ সারির লাইনটাই রাখলেন (নাম + মোট · তাক / জেনেরিক · একক + − পরিমাণ ＋ + ▾ · আরও আছে + মুছুন), শুধু লেখা আর বোতাম ছোট: বড় পর্দায় নাম ১৪px, মোট ১৫px, একক বোতাম ২৪px, −/＋ ২৮px। লাইন ১৩১px → ১১১px; একক বোতাম এখন সরু কার্টেও বোতাম থাকে (২৪৮px পর্যন্ত, তার নিচে ড্রপডাউন)। ফোনে আঙুলের মাপের উঁচু বোতাম আগের মতো, শুধু লেখা এক ধাপ ছোট। `pos/CartLine.jsx`। **ওষুধের কার্ডে দাম এক লাইনে (২০২৬-১১-২২):** আগে দাম (৳৮০) আর একক (/বোতল) দুই লাইনে, পাশে ফাঁকা। এখন এক সারি: বাঁয়ে স্টক (৯ বোতল) · ডানে "৳৮০/বোতল"। প্রতিটা কার্ড এক লাইন খাটো। ৩২০px ফোনে লম্বা স্টক ("১ স্ট্রিপ + ৮ ট্যাবলেট") দাম পাশে রেখেই ২ লাইনে ভাঙে, কাটে না। `pos/MedCard.jsx`। ফাঁক কমানো: সারির মাঝে ৬px → ৪px, ব্যাজ (কম / মেয়াদ কাছে / Rx) ২২px → ২০px, স্টক-নেই কার্ডের বোতাম ২৬px → ২২px — সব কার্ড সমান উঁচু (১১৪px)। **দ্রুত তালিকায় ছোট ছবি (২০২৬-১১-২২):** ⋯ → "ছবি দেখান" চালু থাকলে প্রতিটা লাইনে নামের বাঁয়ে ২৮px ছবি (ট্যাবলেট / সিরাপ / স্যাশে এক নজরে); বন্ধ = আগের মতো শুধু লেখা (ধীর PC)। লাইনের উচ্চতা বাড়ে না (ছবি নাম + জেনেরিকের দুই লাইনের চেয়ে ছোট)। একই সুইচ কার্ডের ছবিও চালায়, শুরুতে চালু। `pos/TableParts.jsx` `MedRow` `showImage`। **ছবি কোথায় — ৩টা পছন্দ (২০২৬-১১-২২):** চালু / বন্ধ সুইচের বদলে "ওষুধের ছবি": **নেই** (শুধু লেখা, ধীর PC) · **পাশে ছোট** (ডিফল্ট, নামের বাঁয়ে) · **ওপরে বড়** (কার্ডের পুরো চওড়ায় ৯৬px ছবি, নিচে নাম · স্টক · দাম · ব্যাজ — অনলাইন দোকানের মতো; কার্ড ~১১৪ → ~২১৩px, এক পর্দায় প্রায় অর্ধেক ওষুধ)। দ্রুত তালিকা আর টেবিলে ছবি সবসময় পাশে ছোট। দুই জায়গায়: দোকানের সেটিং → বিক্রির কাউন্টার (`stk_settings.pos.imgMode`) আর কাউন্টারের ⋯ (`sales_posPrefs.imgMode`; পুরনো `images:false` = নেই); "সব কাউন্টারে একই চেহারা" চালু থাকলে দোকানেরটা। **ছবি না থাকলে:** দোকানের ছবি → সবার তালিকার ছবি → **ক্যাটাগরির ছবি** (Admin → ক্যাটাগরি → "ছবি") → ক্যাটাগরির রঙে আঁকা প্যাকেট (বড় খালি ঘর কখনো নয়)। `ui/MedPack.jsx` `MedCover`, `MedImage placeholder`, `pos/look.jsx` `IMG_MODES`। সব ধরনে একই কাজ চলে (যোগ, ইউনিট, পরিমাণ, লাইন বদলান, ছাড়, টাকা নেওয়া, শর্টকাট)।
- **রঙ:** সবুজ · নীল · বেগুনি · কমলা · ধূসর; আলো / অন্ধকার দুটোতেই চলে।
- **কে বদলায়:** মালিক সেটিং → বিক্রির কাউন্টারে দোকানের জন্য ঠিক করেন; "সব কাউন্টারে একই চেহারা" চালু করলে ক্যাশিয়ার বদলাতে পারে না। নাহলে প্রতিটা কাউন্টার বিক্রির পাতার ওপরে ডানের ⋯ → "পাতা দেখতে কেমন" থেকে নিজেরটা বাছে। ⋯-তে "দোকানের সব সেটিং — বিক্রির কাউন্টার" লিংকও আছে।
- **ফোনে সবসময় কার্ড** (টেবিল ফোনে আঁটে না)।
- **কোড:** pos/look.jsx (চেহারা, রঙ, বাছার বক্স), pos/TableParts.jsx (কার্ট টেবিল, ওষুধের তথ্যের সারি, তালিকার লাইন, ক্যাটাগরি)। আসল বিল্ডে: দোকানের ডিফল্ট সেটিং টেবিলে, কাউন্টারের পছন্দ ডিভাইস / ইউজার অনুযায়ী।
- **ছোট ও পরিপাটি (২০২৬-১১-১৫):** খোঁজার ঘর ও তার বোতাম ছোট; ওষুধের কার্ড সব একই উচ্চতা (নাম এক লাইনে, জেনেরিক · কোম্পানি এক লাইনে, Rx / কম / মেয়াদ কাছে তাকের লাইনেই, স্টক না থাকলে ছোট "কাছে" আর বিকল্প বোতাম সেই লাইনে) — ফাঁকা জায়গা নেই, এক স্ক্রিনে বেশি ওষুধ; ডেস্কটপে ছাড়, টাকা নেওয়া, হোল্ড, Pay বোতাম ছোট।
- **পরীক্ষা (২০২৬-১১-১৫):** পুরো বিক্রি চালিয়ে দেখা হয়েছে — খোঁজা + Enter (৩*napa), F2/F4/F6/F9, Alt+1/2/3, ↑/↓ পরিমাণ, ছাড়, কাস্টমার, নগদ ও বাকিতে বিক্রি (সাধারণ কাস্টমারে বাকি আটকায়), হোল্ড ও ফিরিয়ে আনা, রসিদ, স্টক কমা, আজকের বিক্রি, ফেরত, দিনশেষ; টেবিল আর দ্রুত তালিকায় বিক্রি; ফোনে বিক্রি। ঠিক করা হয়েছে: Alt+1/2/3-এ ইউনিট বদলালে কার্সর পরিমাণের ঘর থেকে চলে যেত; ছাড়ের বক্সে %/৳/মোট বোতাম চাপা পড়ত।
- **Pay বোতাম কী করবে (২০২৬-১১-১৫):** ৫টা ধরন — সেভ + রসিদ স্ক্রিনে (ডিফল্ট) · শুধু সেভ, পরের কাস্টমার (প্রিন্টার নেই / ভিড়) · সেভ + প্রিন্ট · সেভ + SMS · প্রিন্ট ও SMS। দোকানের ডিফল্ট: সেটিং → বিক্রির কাউন্টার (`pos.payAction`)। কাউন্টার নিজে বাছে Pay-এর পাশের ▲ থেকে (বাছলে সাথে সাথে সেটাই হয় আর পরের বার থেকেও Pay সেটাই করে) বা ⋯ → "Pay বোতাম কী করবে" থেকে; "দোকানের ডিফল্টে ফেরান" দিয়ে আগের মতো। Pay বোতামে ছোট আইকন দেখায় এখন কী হবে। F10 সবসময় প্রিন্টসহ। কোড: `PAY_ACTIONS`, `payActionOf` (pos/look.jsx), `runPay` (Pos.jsx)।
- **টেবিল চেহারার কার্ট:** কলাম সরু (ইউনিট, স্টক, পরিমাণ) যাতে ওষুধের নাম পুরো দেখায়; প্রতিটা লাইনে ⋯ → % ছাড় / দাম বদল, সবসময় এই ইউনিটে, বাদ দিন।
- **খোঁজার ঘর:** ক্লিক করলে ১px পাতলা রঙিন বর্ডার, ভেতরে দ্বিতীয় দাগ নেই।
- **ছোট ঠিকঠাক (২০২৬-১১-১৫):** "Preferred" → "সবসময় Strip-এ দিন / আসে"; ওপরের "বেশি বিক্রি হয় · দ্রুত মোড — এক চাপে…" সারি বাদ (মোড ⋯-তে বাছা হয়, তালিকা নিজেই বোঝায়)। রসিদ প্রিন্ট: ৫৮ / ৮০ mm বাছলে প্রিন্টে পাতার মাপ সেই রোলের, মার্জিন নেই, লেখা ৪৮ / ৭২ mm চওড়া, লম্বা রসিদ কাটে না (`PrintStyle paper`, pos/Receipt.jsx)। নেট ছাড়া বিক্রি আবার যাচাই — C1-OFF-0001 সারিতে জমে, নেট এলে মিলে যায়।
- **কার্ডের লেবেল (২০২৬-১১-২১):** ফোনে সরু কার্ডে দামের পাশে জায়গা কম ছিল, তাই "মেয়াদ কাছে" দুই লাইনে ভেঙে কার্ডের উপর চেপে বসত (Monas 10)। এখন লেবেলগুলো দামের নিচে নিজের পুরো লাইনে বসে, ক্রম: Rx / নিয়ন্ত্রিত → কম → মেয়াদ কাছে → তাক। কোনো লেবেল ভাঙে না বা আধা কাটে না। জায়গা না হলে শেষেরটা (সাধারণত তাক) লুকায়, কার্ডে মাউস রাখলে সব দেখা যায়। কার্ড আগের চেয়ে সামান্য উঁচু, সব কার্ড একই উচ্চতা। যাচাই: ফোনে Monas "Rx · কম · মেয়াদ কাছে" এক লাইনে, কম্পিউটারে তাকসহ সব। FE only — `pos/MedCard.jsx`।
- **সব কার্ড যাচাই (২০২৬-১১-২১):**
  - ডেমোর ১৬টা ওষুধের কার্ড ৫ মাপে মেপে দেখা হয়েছে: ৩২০, ৩৭৫, ৭৬৮, ১২৮০, ১৯২০px। সাথে কার্টে থাকা অবস্থা আর ছবি-ছাড়া কার্ডও।
  - কোথাও কিছু উপরে চেপে বসে না, লেখা ভাঙে না, কার্ডের বাইরেও যায় না।
  - **একটা ঠিক করা হয়েছে:** কার্টের "২ ✓" ব্যাজ নামের শেষ অংশ ঢেকে দিচ্ছিল। এখন ছোট "২✓" বসে ছবির কোণে (দোকান-অ্যাপের মতো), তাই নাম পুরো জায়গা পায় ("Seclo 20" ৩২০px-এও পুরো দেখা যায়)। ছবি বন্ধ থাকলে ব্যাজ উপরের ডান কোণে, নাম তার আগে থামে।
  - **ইচ্ছে করে রাখা:** ৩২০ / ৩৭৫px-এ কয়েকটা কার্ডে তাক নম্বর লুকায় (কার্ডে মাউস রাখলে দেখা যায়)।
  - **ইচ্ছে করে রাখা:** খুব লম্বা নাম "…" দিয়ে কাটে ("Savlon Liquid 100 ml" সব মাপে; "Azithrocin 500" শুধু ৩২০px-এ)। নাম এক লাইনে রাখা ২০২৬-১১-১৫-এর সিদ্ধান্ত।
- **নাম দুই লাইনে (২০২৬-১১-২১, মালিকের সিদ্ধান্ত):**
  - ওষুধের নাম এখন দরকার হলে দুই লাইনে যায়, যাতে শক্তি (mg) কখনো কাটা না পড়ে ("Azithrocin 250" বনাম "500")। আগের "নাম এক লাইনে" নিয়ম এখানে বদলানো হলো।
  - যে কার্ডের নাম দুই লাইনে যায় শুধু সেটা একটু উঁচু হয়। একই সারির পাশের কার্ডও সমান হয়।
  - স্টক-নেই কার্ডে ছোট ফোনে বিকল্প ওষুধের বোতাম ("Zimax 500") এখন নিজের লাইনে নামে। আগে চেপে "2…" হয়ে যেত।
  - যাচাই: ৩২০px-এ Azithrocin 500 আর Napa Syrup দুই লাইনে পুরো দেখা যায়। ৩৭৫ আর ১২৮০px-এ শুধু Savlon Liquid 100 ml দুই লাইনে যায়। ১৬টা কার্ডের কোনোটায় কিছু উপরে চেপে বসে না।
  - **বাকি:** ৩২০px-এ "Savlon Liquid 100 ml" দুই লাইনেও আঁটে না, শেষে "…" থাকে। এত লম্বা নাম খুব কম।
- **স্টক-নেই কার্ড আর উঁচু নয় (২০২৬-১১-২১):**
  - "চাওয়া রাখুন" আর বিকল্প ওষুধের বোতাম অন্য কার্ডের লেবেল-লাইনের উচ্চতায় বসে (২৬px)। উপরের ফাঁকাও কমানো হয়েছে।
  - ফোনে (৩৭৫px) সরু কার্ডে বিকল্প বোতামের ছোট আইকন লুকায়, যাতে দুটো বোতাম এক লাইনে আঁটে। মাউস রাখলে "বিকল্প" লেখা দেখায়।
  - যাচাই: Azithrocin আর পাশের Monas একই উচ্চতা, কম্পিউটারে (১৩৪ / ১৩৫px) আর ফোনে (১৩১ / ১৩১px)। শুধু ৩২০px-এর খুব ছোট ফোনে বোতাম দুই লাইনে নামে।
- **৭২০px-এ পপআপ পর্দার বাইরে (২০২৬-১১-২১):**
  - ৬৪০–৭৮০px চওড়া পর্দায় (ছোট ট্যাবলেট, সরু জানালা) কার্ডের দুই পাশেই ৩২০px পপআপের জায়গা থাকে না। তখন "চাওয়া রাখুন" পপআপ ডান দিকে পর্দার বাইরে চলে যেত (৭২০px পর্দায় ডান কিনারা ৮০২px)।
  - ঠিক করা হয়েছে সাইট-জুড়ে সব পপআপে (`ui/overlays/Popover.jsx`, `shift` এখন পাশাপাশিও সরায়): জায়গা না থাকলে পপআপ পর্দার ভেতরে সরে আসে, কার্ডের উপর একটু পড়লেও কাটা পড়ে না।
  - পাতা নিজে কোনো মাপে পাশে স্ক্রল হয় না। যাচাই: ৬৬০, ৭২০, ৮০০, ৯০০, ১০২৪px। উপরের ড্রয়ার / আজ / হোল্ড চিপের সারি ইচ্ছে করে পাশে সরে (স্ক্রলবার লুকানো)।
- **ছোট উচ্চতার ল্যাপটপে কার্টের জায়গা (২০২৬-১১-২১):**
  - ল্যাপটপে (৭৬৮px-এর বেশি চওড়া) কার্টের নিচের অংশ ছোট করা হয়েছে, যাতে উপরে কার্টের ওষুধ বেশি দেখা যায়।
  - **মোটের সারি:** "% ছাড়" আর "লাভ" বাঁয়ে। ডানে "মোট দিতে হবে ৳১২৫", তার নিচে ছোট লেখায় MRP · ভ্যাট। আগে এগুলো দুই সারিতে ছিল।
  - **পেমেন্টের মাধ্যম:** ৬টা বোতামের সারির (ক্যাশ · বিকাশ · নগদ · রকেট · বাকি · ভাগে) বদলে "নিলাম" সারির শুরুতে একটা dropdown ("ক্যাশ ▾")। বাকি বা ভাগে বাছলে dropdown নিজের লাইনে থাকে, পাশে ছোট লেখা।
  - ফোনে আগের মতোই বড় বোতাম, কারণ আঙুলে চাপা সহজ।
  - যাচাই (১৩৬৬×৬৫০): নিচের অংশ এখন ১৫৫px, আগে ~২২৫px। কার্ট প্রায় এক সারি বেশি পায়। dropdown-এ ভাগে, বাকি (কাস্টমার তালিকা খোলে, বোতাম "বাকিতে দিন") আর ক্যাশ ঠিকমতো কাজ করে। ফোনে ৬টা বোতামই আছে। Build পাস।
- **কার্টের সতর্কবার্তা ছোট (২০২৬-১১-২১):**
  - সাধারণ সতর্কতা ("একই ধরনের ওষুধ", "একই ওষুধ দুবার", "একসাথে খেলে সমস্যা") এখন এক লাইন: "দেখে নিন: …" + "ঠিক আছে"। ▾ চাপলে পুরো তালিকা খোলে, আবার চাপলে বন্ধ হয়। একাধিক থাকলে "+১" দেখায়।
  - উচ্চতা আগে ~১১০px ছিল, এখন ৪৮px। ল্যাপটপে কার্টে আরেকটা ওষুধ বেশি দেখা যায়।
  - **জরুরি (অ্যালার্জি):** আগের মতোই পুরো খোলা লাল বক্স। নিরাপত্তার জন্য কখনো ভাঁজ হয় না।
  - সতর্কবার্তার লেখা এখন সহজ বাংলায়, ওষুধের নাম আর শ্রেণি (PPI) ইংরেজিতে। একই লেখা ডাক্তারের প্রেসক্রিপশন প্যাডেও (`doctor/lib.js` → `safetyChecks`)।
  - যাচাই (১৩৬৬×৬৫০): Seclo 20 + Sergel 20 → এক লাইন ৪৮px। খুললে ১১৭px, বন্ধে আবার ৪৮px। "ঠিক আছে" চাপলে চলে যায়। Build পাস।
- **ফোনে POS কার্ট যাচাই (২০২৬-১১-২১):**
  - ৩৭৫ আর ৩২০px-এ দেখা হয়েছে: কার্টের নিচের বার, কার্ট শিট (উপর থেকে নিচ, লাইনের ▾ খোলা অবস্থাসহ) আর টাকা নেওয়ার শিট। কোথাও কিছু চেপে বসে না, পাতা পাশে স্ক্রল হয় না। শেষ কার্ডও নিচের বারের উপরে থাকে।
  - **ঠিক করা:** কার্টের লাইনে ওষুধের নাম ৩২০px-এ কেটে যেত ("Savlon Liquid 10…", শক্তি হারাত)। এখন নাম দুই লাইন পর্যন্ত যায়, আর "কম আছে" / "প্রেসক্রিপশন" লেবেল দরকার হলে পরের লাইনে নামে (`pos/CartLine.jsx`)। কার্ডের নিয়মের মতো: শক্তি কখনো কাটা যাবে না।
- **কার্টের লাইনে তাক সবসময় (২০২৬-১১-২১, মালিকের সিদ্ধান্ত):**
  - ক্যাশিয়ার আগে সব ওষুধ কার্টে তোলেন, তারপর কার্ট দেখে তাক থেকে নামান। তাই তাক নম্বর এখন প্রতিটা লাইনের স্টকের লেখার শুরুতে: "📍 B-02 · আরও আছে: ১১৫ স্ট্রিপ"। লাইনের উচ্চতা বাড়েনি।
  - ভাঁজের ভেতর থেকে তাক সরানো হয়েছে (এক জায়গায় একবার)। ব্যাচ, মেয়াদ আর "% ছাড় / দাম" ভাঁজেই থাকে।
  - যাচাই: ১৩৬৬px আর ৩২০px দুই মাপেই কাটা পড়ে না। Build পাস।
- **ছাড়ের নিয়ম (এখন যেমন, `pos/logic.js` → `priceCart`):**
  1. আগে লাইনের ছাড় (% অথবা নতুন দাম)।
  2. তারপর বিলের ছাড় (% / ৳ / "মোট = ৳…")। % হলে MRP থেকে যোগ হয়, গুণ নয় (লাইন ৩% + বিল ৫% = ৮%)। ৳ হলে ওষুধগুলোতে ভাগ হয়।
  3. দুই ছাড় মিলে প্রতিটা ওষুধের সর্বোচ্চ ছাড় (`maxDisc`) পার হয় না। পার করতে ম্যানেজারের PIN লাগে।
  4. কাস্টমারের ডিফল্ট % বিলের ছাড়ের ঘরেই বসে। আলাদা যোগ হয় না, ক্যাশিয়ার F6-এ বদলালে বদলায়।
  5. তারপর রাউন্ড, তারপর ভ্যাট।
- **ছাড়ের বোতামে কোথা থেকে এল (২০২৬-১১-২১):** বিলের ছাড়ের বোতামে এখন উৎস লেখা থাকে।
  - কাস্টমারের নিজের % নিজে থেকে বসলে: **"৫% (কাস্টমার)"**।
  - ক্যাশিয়ার সেটা বদলালে: **"১০% (বদলানো)"**, মাউস রাখলে দেখায় "কাস্টমারের ছাড় ছিল ৫% — ক্যাশিয়ার বদলেছেন"।
  - কাস্টমারের ছাড় না থাকলে ক্যাশিয়ারের দেওয়া ছাড়ে কোনো লেখা নেই।
  - যাচাই: Abdul Karim বাছতে "৫% (কাস্টমার)", ১০% দিতে "১০% (বদলানো)", আবার ৫%-এ ফিরলে "৫% (কাস্টমার)"। ৩২০px ফোনেও এক লাইনে। Build পাস।
  - আসল অ্যাপে বিক্রির রেকর্ডে `discount_source` (customer / changed / counter) রাখা ভালো, যাতে মালিক রিপোর্টে দেখতে পারেন কোন বিলে ছাড় বদলানো হয়েছে।
- **কার্টে তাক: নামের নিচে, তাকের লেবেলের মতো (২০২৬-১১-২১):**
  - তাক নম্বর এখন জেনেরিক লাইনের শুরুতে ছোট বক্সে: "[📍 B-02] Omeprazole · 20 mg"। মোটা অক্ষর, হালকা পটভূমি।
  - কারণ: ওষুধ নামানোর সময় চোখ আগে নামে যায়, তারপর তাকে। নিচের লাইনে স্টকের ধূসর লেখায় মিশে যেত, তাই সেখান থেকে সরানো হয়েছে।
  - **একবারের ঝলক:** নতুন ওষুধ যোগ হলে, বা একই ওষুধ আরও যোগ হলে, শুধু সেই লাইনের তাক-বক্স একবার (~১.২ সেকেন্ড) হলুদ হয়ে জ্বলে ওঠে।
    - কখনো বারবার জ্বলে না।
    - অন্য কিছু চাপলে বা ফোনে কার্ট আবার খুললে জ্বলে না।
    - "কম নড়াচড়া" সেটিং চালু থাকলেও জ্বলে না (`.rack-flash`, `index.css`)।
  - যাচাই: ল্যাপটপে যোগ করলে জ্বলল। আবার যোগ করলে শুধু সেই লাইন জ্বলল। ছাড়ের বক্স খুললে কিছু জ্বলল না। ফোনে কার্ট খুললে কিছু জ্বলল না। দুই মাপেই কাটা পড়ে না। Build পাস।
- **কার্টের লাইন হালকা করা (২০২৬-১১-২১):**
  - তাক এখন বক্স ছাড়া, সবুজ মোটা অক্ষরে "📍 B-02"। আগে ধূসর বক্সে ছিল, দেখতে আরেকটা বোতামের মতো লাগত।
  - এককের বোতামের ধূসর পটভূমি সরানো হয়েছে। শুধু বাছা এককটা হালকা সবুজ পটভূমি আর নিচের দাগ দিয়ে চিহ্নিত। এক চাপে বদলানো আগের মতোই, dropdown নয়, কারণ বক্স / স্ট্রিপ বদল কাউন্টারে প্রায়ই হয়।
  - যোগ হলে তাকের একবারের ঝলক আগের মতো থাকে। যাচাই: ফোনে light mode-এ দেখা হয়েছে। Build পাস।
- **এককের বোতামে পাতলা border (২০২৬-১১-২১):** প্রতিটা একক (বক্স / স্ট্রিপ / ক্যাপসুল) এখন পাতলা border-এর বোতাম, যাতে বোঝা যায় চাপা যায়। বাছা এককে সবুজ border আর হালকা সবুজ পটভূমি। ৩২০px-এর মতো সরু জায়গায় আগের মতো dropdown। যাচাই: ফোন ৩৭৫ / ৩২০px, light mode। Build পাস।
- **তাক মোটা নয়, শুধু রঙে (২০২৬-১১-২১):** কার্টের লাইনে তাক এখন সাধারণ অক্ষরে, শুধু সবুজ রঙে আলাদা। পরে একটা ডট দিয়ে জেনেরিক থেকে আলাদা: "📍 B-02 · Omeprazole · 20 mg"। যোগ হলে একবারের ঝলক আগের মতো। যাচাই: ফোন ৩৭৫px, light mode। Build পাস।
- **তাক সব জায়গায় একই চেহারা (২০২৬-১১-২১):** POS-এ তাক এখন সব জায়গায় সবুজ 📍, সাধারণ অক্ষরে: ওষুধের কার্ড, কার্টের লাইন, যোগ-করার বক্স (সবুজ ব্যাজ), আর তালিকা-দেখার সারি। একই জিনিস, একই চেহারা।
  - কার্ডে তাক আগের মতো লেবেল সারির শেষে থাকে, কারণ আগে দরকার "কম" / "মেয়াদ কাছে"। ছোট ফোনে জায়গা না হলে তাক লুকায়।
  - ঝলক শুধু কার্টে।
  - যাচাই: ফোন ৩৭৫px light mode-এ কার্ড আর যোগ-করার বক্সে সবুজ দেখা গেছে। Build পাস।
- **কার্ডেও তাক নামের নিচে (২০২৬-১১-২১):**
  - ওষুধের কার্ডে তাক এখন জেনেরিক লাইনের শুরুতে, কার্টের মতো একই জায়গায়: "📍 A-01 · Paracetamol + …"।
  - তাক সবসময় দেখা যায়, আগে ছোট ফোনে লুকাত। কাটা পড়ে শুধু জেনেরিক বা কোম্পানির নাম, মাউস রাখলে পুরোটা দেখা যায়।
  - নিচের লেবেল সারিতে এখন শুধু সতর্কতা থাকে (Rx / কম / মেয়াদ কাছে)।
  - স্টকের লেখা দরকার হলে দুই লাইনে যায়, কাটা পড়ে না ("১ স্ট্রিপ + ৮ ট্যাবলেট", ৩২০px)।
  - যাচাই: ৩৭৫ আর ৩২০px-এ ১৫টা কার্ড, সবগুলোতে তাক দেখা যায়, স্টক কাটে না, কোনো লেবেল লুকায় না। Build পাস।
- **দোকানের নিজের লম্বা তাকের নাম (২০২৬-১১-২১):** মালিক নিজের মতো নাম দেন ("ফ্রিজ ১", "উপরের তাক বাম দিক", "কাউন্টারের নিচের ড্রয়ার ৩")।
  - **কার্ড:** নামের নিচের লাইন আগে পায় তাক।
    - তাক ছোট হলে পাশে জেনেরিকও দেখায় ("📍 B-02 · Esomepr…")।
    - তাক লম্বা হলে পুরো লাইন তাকের, জেনেরিক ওই কার্ডে লুকায়। খুব লম্বা হলে শেষে "…"।
    - মাউস রাখলে তাক, জেনেরিক আর কোম্পানি সব দেখা যায়।
  - **কার্ট (যেখান দেখে ওষুধ আনা হয়):** তাক সবসময় পুরো দেখায়। লম্বা হলে জেনেরিক নিচের লাইনে নামে।
  - **যাচাই (৩৭৫px):** তিনটা লম্বা নাম কার্টে পুরো দেখা গেছে। কার্ডে ছোট তাকের সাথে জেনেরিক দেখা গেছে। Build পাস।
- **একাধিক বিকল্প ওষুধ — তালিকা (২০২৬-১১-২১):**
  - **বিকল্প মানে:** একই জেনেরিক আর শক্তির অন্য ওষুধ, যা স্টকে আছে (`findSubstitutes`)।
  - **একটা থাকলে:** কার্ডে তার নাম ("⇄ Zimax 500"), এক চাপে কার্টে।
  - **কয়েকটা থাকলে:** কার্ডে **"বিকল্প ৩টা"**। চাপলে বোতামের পাশে তালিকা খোলে (`pos/SubsList.jsx` → `SubsPopover`, ফোনে নিচের শিট)।
    - প্রতি সারিতে নাম · কোম্পানি · 📍 তাক · কত আছে · দাম, আর দামের তুলনা ("৳১৫ কম / স্ট্রিপ", "দাম একই")।
    - সারিতে চাপলে কার্টে যায় "Azithrocin 500-এর বদলে" হিসেবে (`subFor`, বিক্রিতে "Substitution" অডিট আগের মতো)।
  - **চাওয়া রাখার পপআপ:** একটা থাকলে আগের মতো সবুজ লাইন। কয়েকটা থাকলে সবুজ বাক্সে সবগুলো, প্রথমে ৩টা, বাকিগুলো "আরও N টা দেখুন"-এ।
  - **দোকানে তোলা নেই এমন ওষুধ** (মূল তালিকা থেকে খুঁজলে): দোকানে একই জেনেরিকের ওষুধ থাকলে সবুজ "⇄ Seclo 20" / "বিকল্প Nটা" বোতাম। নামের ঘর ≥১০rem, বোতাম দরকার হলে নিচে নামে।
  - **ডেমো ডেটা:** Tridosil 500 (Incepta, D-02) আর Azin 500 (ACME, D-02) যোগ হয়েছে, এখন Azithrocin-এর বিকল্প ৩টা। Store key v86, তাই ডেমো ডেটা নতুন করে শুরু হয়।
  - **যাচাই:**
    - ফোন: "বিকল্প ৩টা" → তালিকা → Tridosil চাপলে কার্টে গেল।
    - চাওয়া পপআপে ৩টাই দেখা গেল।
    - Losectil খুঁজলে "⇄ Seclo 20" দেখা গেল।
    - ল্যাপটপে তালিকা বোতামের পাশে খুলল।
    - Build পাস।

## আপডেট ২০২৬-১১-২৬: ক্যাশিয়ার হয়ে বিক্রি করে দেখা — যা বদলাল
- বিক্রি শেষের শিট: "প্রিন্ট" আর "নতুন বিক্রি" নিচে আটকে থাকে (Enter = নতুন বিক্রি আগের মতো); SMS রসিদের নিচে।
- কার্টে তোলার বক্স খোলে শুধু: নামের মিল, Rx (সহজ মোডে), নিয়ন্ত্রিত, স্টকের বেশি, ≤৭ দিনে মেয়াদ। স্টক কম / মেয়াদ কাছে = কার্ট লাইনের ট্যাগ।
- কার্ড / কার্ট / টেবিলের ছোট লেখা ~১৩px। বক্স আর প্রেসক্রিপশন ফর্মের বাটন সারি নিচে আটকে থাকে।
- অঙ্ক: ভাষা যেটা, অঙ্কও সেটা (বাংলা → ০-৯ বাংলা, English → 0-9)।

## আপডেট ২০২৬-১১-২৭: আরও সহজ
- কার্টে তোলার বক্সে "সাবধান"-এর কারণ পুরো লেখা থাকে।
- সহজ মোডেও এক এককের, সতর্কতা ছাড়া ওষুধ চাপলেই কার্টে।
- দোকানে মিল পেলে মূল লিস্টের ওষুধ শুধু ভালো মিলে দেখায়।
- ⋯ মেনুর লিংক অনুমতি অনুযায়ী (ক্যাশিয়ার ফেরত/কোটেশন দেখেন না, যদি অনুমতি না থাকে)।

## আপডেট ২০২৬-১১-২৭ (২): যাচাইয়ের পর
- ছাড়ের বক্সে আসল ছাড় আর মোট এক লাইনে; সতর্কতা একটাই।
- ভাগে টাকা: একটা ঘর ফাঁকা থাকলে বাকি টাকা নিজে সেখানে; বাটন "৳X এখানে"।
- প্যাকের বারকোড স্ক্যানে বক্স ছাড়া কার্টে।
- বাকির রসিদে কাস্টমারের মোট বাকি।
