# Returns & Exchanges / ফেরত ও বদল
**Portal:** Pharmacy · **Menu:** বিক্রি → ফেরত ও বদল (shown only with permission `return`) · **Routes:** `/pharmacy/returns`, `/pharmacy/returns?inv=INV-…` · **Who:** roles with `return` (Owner, Co-owner, GM, Branch manager, Manager, Pharmacist by default) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
Takes medicine back **from the original invoice**. Staff pick the invoice, the lines and quantity, a reason and the condition. Good stock goes back to its batch as sellable (movement `Sale Return`); damaged/expired goes to বিক্রি বন্ধ (quarantine) for later supplier return or destruction. Money goes back as ক্যাশ ফেরত, বাকি থেকে বাদ, or বদল (exchange: the return amount becomes credit on a new POS bill).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab "নতুন ফেরত" — find invoice (`return-find`) | Search invoice/customer; recent invoices | Pick invoice |
| Line picker | Each line: sold qty, already returned, qty −/+ (max = sold − returned), amount pro-rata; "পুরোটা ফেরত হয়ে গেছে" | Choose qty |
| Reason chips (`RETURN_REASONS`) | ভুল আইটেম / কাস্টমার মত বদলেছে / ক্ষতিগ্রস্ত / মেয়াদ শেষ — damaged/expired auto-set condition | Pick |
| Condition | ভালো → স্টকে ফিরবে; ক্ষতিগ্রস্ত / মেয়াদ শেষ → বিক্রি বন্ধ | Pick |
| Refund choice | ক্যাশ · বাকি থেকে বাদ (only named customer) · অন্য ওষুধে বদল | ফেরত সম্পন্ন করুন / ফেরত সেভ করে বদল করুন |
| Done card | RT number, amount, where stock went, what to do with money | নতুন ফেরত |
| Tab "ফেরতের তালিকা" | Past returns with condition + refund badges | — |
| Tab "বিক্রি বন্ধ" (quarantine list from returns) | Rows `held` → সাপ্লায়ারকে ফেরত / নষ্ট (with reason) | Status change |

## 3. User flows
**A. Cash refund, good condition**
1. Pharmacist opens Sales → invoice → ফেরত (or searches here). 2. Picks Seclo 1 Strip, reason "কাস্টমার মত বদলেছে", condition ভালো, refund ক্যাশ. 3. Server: stock +10 caps back to the batch it was sold from, movement `Sale Return`, return row, invoice `returned_base_qty` updated, register cash-out row "Return refund RT-…". 4. Done card: "ক্যাশ ফেরত দিন".

**B. Damaged → quarantine, due adjusted**
1. Reason ক্ষতিগ্রস্ত → condition auto "damaged". 2. Refund বাকি থেকে বাদ (customer has due). 3. Server: quarantine row (status `held`, batch from the sale), customer ledger credit, no sellable stock change.

**C. Exchange**
1. Refund "অন্য ওষুধে বদল" → save return → POS opens with banner "বদল — ফেরত RT-…: ৳X বিল থেকে বাদ যাবে". 2. Cashier adds the replacement; payable = new total − credit (if credit > total → change shown as cash back). 3. New invoice stores `exchange_return_id` and `exchange_credit`; note "Exchange of …".

## 4. Business rules
- Return only against an existing, non-voided invoice; per line `return_qty ≤ sold_base_qty − already_returned_base_qty` (server-enforced).
- Amount per line = line `net_amount / base_qty × return_base_qty` (pro-rata of what the customer actually paid, after discounts), rounded to 2 decimals. Service lines are not returnable.
- Stock destination: condition `good` → the **same batch** it was allocated from (`sale_line_batches`); if that batch has expired or no longer exists → the latest-expiry live batch; if none → new batch `RET…` (prototype gives expiry +180 days — must instead keep the original batch's expiry). `damaged`/`expired` → `quarantine_items` (never sellable).
- Keep unit/batch of the original line (POS_BRIEF): return lines reference `sale_line_id`, not just medicine_id (prototype merges by medicine).
- Refund `cash` → cash out from the current open register session (register must be open); `due` → only for a named customer, reduces due (not below 0 — excess becomes ? see open questions); `exchange` → credit consumed by the next POS bill for the same customer.
- COGS reversal at the original `unit_cost` (not today's WAC) for good-condition returns; damaged/expired returns become inventory loss when disposed (see profit-loss.md).
- Loyalty: returned amount removes points (`floor(amount / perTaka) × points`).
- Controlled/Rx lines: dispensing register gets a negative/return entry *(proposed)*.
- Shop policy text on invoice "ওষুধ ফেরত ৭ দিনের মধ্যে, রসিদসহ" — return window not enforced (open question).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `sale_returns` | id, pharmacy_id, outlet_id, return_no (`RT-…`), sale_id, customer_id, reason (`wrong`/`changed`/`damaged`/`expired`), condition (`good`/`damaged`/`expired`), refund (`cash`/`due`/`exchange`), amount, note, by_user_id, register_session_id, exchange_sale_id (filled when used), returned_at | idx (sale_id), (pharmacy_id, returned_at) |
| `sale_return_lines` | id, sale_return_id, sale_line_id, medicine_id, base_qty, amount, batch_id, unit_cost | |
| `quarantine_items` | id, pharmacy_id, outlet_id, medicine_id, batch_id, batch_no, expiry, base_qty, cost, reason, source (`return`/`stock`), ref_type/ref_id, status (`held`/`supplier`/`disposed`/`released`), challan_id, decided_at | shared with Stock (`sales_quarantine`) — owned by stock.md |
| `register_cash_entries` | cash-out row for cash refunds | see day-close-register.md |
| `customer_ledger_entries` | type `return_credit` | see customers-dues-loyalty.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/sales/{id}/returnable` | — | lines with sold/returned/max base qty and unit amount | `return` |
| POST | `/api/v1/pharmacy/sale-returns` | sale_id, lines[{sale_line_id, base_qty}], reason, condition, refund, note | `{id, return_no, amount, credit_token?}` (`saveSaleReturn`) | `return` |
| GET | `/api/v1/pharmacy/sale-returns?from=&to=&q=` | — | list | `return` |
| PATCH | `/api/v1/pharmacy/quarantine/{id}` | status `supplier`/`disposed`, reason | row (`setQuarantineStatus`) | `stock_adjust` (see stock.md) |

## 7. Backend responsibilities (not visible on screen)
- `SaleReturnService` transaction: lock sale lines (returned qty) + target batches; validate max qty; compute amounts server-side; insert return + lines; stock movement `Sale Return` (good) or quarantine row (bad); update `sale_lines.returned_base_qty`; ledger entry (due) or register cash-out (cash); issue exchange credit token tied to customer + return.
- Events: `SaleReturned` → loyalty reversal, daily summary adjustment (`reports`), staff `returns` counter, Care Case note if sale had a case.
- Audit: "Sale return" (invoice, lines, amount, refund type, condition).
- Notifications: none to customer by default; owner sees returns in day-close SMS *(proposed)*.

## 8. Integrations with other modules
- **Sales history** (entry point, `returned` flags), **POS** (exchange credit), **Stock / quarantine** (stock.md, expiry-claims.md for supplier challans and destruction), **Customers** (due), **Day close** (cash out), **P&L** (returns line, COGS reversal, losses), **Loyalty**.

## 9. Edge cases
- Same medicine sold in two units on one invoice → return must pick the line (prototype merges by medicine_id).
- Return after the original batch expired → good stock can't go back as sellable; force `expired` condition.
- Refund `due` larger than current due → leftover becomes customer credit or cash (undecided); prototype clamps due at 0 and loses the excess.
- Exchange credit not used (customer leaves) → credit stays on return row; needs expiry or cash-out rule.
- Walk-in invoice → only cash or exchange.
- Register closed → cash refund blocked until opened.

## 10. Open questions
- Return window (7 days on receipt footer) — enforce? Override with permission?
- Excess due-refund handling (customer credit balance?).
- Unused exchange credit lifetime.
- Should returns of Rx/controlled lines be allowed at all, and how are they written in the DGDA register?
- Return of a voided invoice is blocked in UI only via disabled button — confirm rule.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Returns.jsx`.
- Actions: `saveSaleReturn`, `setQuarantineStatus` (pharmacySales.js); `sendToPos([], {source:'exchange', returnId, credit, customerId})` (store.jsx); helper `saleLines`.
- State: `sales_returns`, `sales_quarantine`, `sales[].returned {medicineId: baseQty}`.
- Constants: `RETURN_REASONS` (pharmacySales.js).
- data-tour: `return-find`. Demo: `RT-201` (INV-1036, Fexo 10 tab, cash ৳90), `QR-101` Napa Syrup damaged.

## আপডেট ২০২৬-১১-১৫: ফেরতের টাকা কখনো দেওয়া টাকার বেশি না
- বিল রাউন্ড হয় (যেমন ৳৮৭.৩০ → ৳৮৭)। আগে ফেরতে লাইনের দাম (৳৮৭.৩০) ফেরত যেত — দেওয়া টাকার চেয়ে ৩০ পয়সা বেশি।
- এখন (`refundAmount`, mock/slices/pharmacySales.js — ফেরতের পাতা আর সেভ একই নিয়মে): বিলের বাকি সব জিনিস ফেরত এলে ঠিক যত টাকা দেওয়া হয়েছিল তার বাকিটা; আংশিক ফেরত পুরো টাকায় রাউন্ড, আর আগের ফেরতসহ কখনো বিলের মোটের বেশি না।
- ফেরতে কে করলেন সেটা এখন লগইন করা ইউজারের নাম (আগে সবসময় "Hasan Ali" লেখা হতো)।

## আপডেট ২০২৬-১১-২৭: যাচাই
- বদলের জমা নতুন বিলের চেয়ে বেশি → রসিদে "পেয়েছি" শুধু কাস্টমারের দেওয়া নোট; জমা থেকে যা ফেরত যায় সেটা আলাদা লাইন "বদলের জমা থেকে ফেরত"।
- খোলা: ফেরত নিন বাটন নিচে আটকে রাখা, বদলে "নতুন বিলে জমা" লেখা, Enter = প্রথম মিল, রসিদ ছাড়া ফেরতে FEFO ব্যাচ আগে থেকে বাছা (STATUS ২০২৬-১১-২৭)।

## আপডেট ২০২৬-১১-২৭ (২): ফেরত এখন drawer
- পাতা নয় — `returns/ReturnDrawer.jsx`। দরজা: বিলের drawer, বিলের ⋯, বিক্রির খাতার "ফেরত নিন", হোম টাইল (`/pharmacy/returns` → `?view=returns&ret=new`), POS খোঁজার ঘরে বিল নম্বর (`returns/billId.js`)।
- ধাপ: (বিল) → কোন ওষুধ কতটা → কারণ → অবস্থা → টাকা; নিচে আটকানো অঙ্ক + বাটন। সেভ = বন্ধ + বার্তা।
- ফেরতের লিস্ট (বিক্রির খাতা → ফেরত): ৫ কলাম, সারি = ফেরতের drawer। বিক্রি বন্ধ = আলাদা ট্যাব।

## আপডেট ২০২৬-১১-২৭ (৩): ফেরতের স্লিপ
- `returns/ReturnSlip.jsx` (৫৮ / ৮০ mm)। সেভের বার্তায় "স্লিপ প্রিন্ট", আর ফেরতের drawer-এ। ক্যাশ ফেরত হলে দুই সইয়ের দাগ।
- backend: স্লিপ শুধু return record পড়ে (id, at, invoice_id, customer, by, lines, reason, condition, refund, amount, due_cut, back, note) — নতুন টেবিল লাগবে না।

## আপডেট ২০২৬-১১-২৭ (৪): রসিদের QR থেকে ফেরত
- QR = `care.app/bill/{invoice}` (রসিদ SMS-এর একই লিংক)। POS খোঁজার ঘরে স্ক্যানারের লেখা বা বিল নম্বর → ফেরতের drawer; ক্যামেরা শিটেও।
- আসল build: QR লাইব্রেরি (আঁকা) + BarcodeDetector / ZXing (ক্যামেরা)। লিংক খুললে কাস্টমার বিল দেখে (ওয়েব) — সেই পাতা আলাদা কাজ।
