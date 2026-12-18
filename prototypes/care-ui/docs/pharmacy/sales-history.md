# Sales History / বিক্রির ইতিহাস
**Portal:** Pharmacy · **Menu:** বিক্রি → বিক্রির ইতিহাস · **Routes:** `/pharmacy/sales` · **Who:** SELLERS (cashier/sales_staff: own shift only; others: assigned outlets) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
The list of every invoice with filters (আজ, ৭ দিন, বাকি বিক্রি, বাতিল (Void), Sync বাকি, method, search by invoice/customer/Rx). Opening an invoice shows lines, payment split, discount, override, returns, profit (only with `view_cost`). From here staff can reprint, start a return (`/pharmacy/returns?inv=`), or Void the whole invoice. Invoices are never edited directly — "বিল সরাসরি বদলানো যায় না".

### Void and the money (2026-11-14)
- **Today's bill:** nothing extra — day close already leaves voided bills out, so the drawer expects less; hand the cash back.
- **Earlier day's bill with money taken** (that money is inside a closed day): the void sheet asks **কীভাবে ফেরত দেবেন?** — ড্রয়ার থেকে ক্যাশ ফেরত (a Cash-out row "বাতিল বিলের টাকা ফেরত — INV…" → today's day close "− তোলা টাকা / ফেরত") · কাস্টমারের অগ্রিমে রাখুন (known customer; comes off the next bill) · অ্যাপের বাইরে মিটিয়েছি (e.g. sent by bKash; recorded only). Stored on `sales[].voided.refund/refundAmount` and `sales_voids`. Backend: refund row in the same transaction as the void.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| List page | Stats (count, total, due), ChipTabs filters with counts, method select, search, rows (invoice, customer, time, method, total, due/void/sync badges) | Open detail |
| Sale DetailDrawer | Lines (unit, qty, amount), gross/discount/round-off/total/paid/change/due, split, cashier, Rx ref, override reason, returns list, void info, profit (`view_cost`) | আবার প্রিন্ট · ফেরত · বাতিল (Void) |
| Void Modal | Reason chips (`VOID_REASONS`) + free text; if no `void` permission → Manager PIN | হ্যাঁ, বাতিল করুন |
| Reprint Modal | Thermal receipt preview (`pos/Receipt.jsx`) | Print |
| "Sync বাকি" banner | Offline invoices not uploaded | Sync now (`sales_syncPending`) |

## 3. User flows
1. **Find & reprint:** cashier searches "INV-1043" → drawer → আবার প্রিন্ট → receipt marked "REPRINT" (server adds reprint count).
2. **Return:** drawer → ফেরত → Returns page pre-filled (see returns-exchange.md). Disabled for voided sales.
3. **Void (manager):** drawer → বাতিল → reason "ভুল কাস্টমার" → confirm → server reverses stock to the original batches (movement `Void`), reverses unpaid due on the customer, marks dispensing rows voided, logs void + audit; list shows strike-through + "বাতিল".
4. **Void (cashier without permission):** same, Manager enters PIN → an override row (kind `void`) is stored with the approver.
5. **Due sales:** filter "বাকি বিক্রি" → collect from Customers / Finance → Dues.

## 4. Business rules
- `due = total − paid` (0 for voided). Lists exclude nothing; totals/stats exclude voided.
- Void allowed only when: not already voided, **no return recorded** on the invoice (UI disables), register session of the sale not yet reconciled *(proposed — see open questions)*, user has `void` or a manager PIN approval with reason.
- Void puts each allocated batch quantity back to the **same batch** (`sale_line_batches`); if that batch no longer exists → latest live batch, else a new batch `VOID…` with WAC cost (prototype behaviour).
- Void reverses: stock, customer due (unpaid part), loyalty (voided sales earn no points), dispensing rows (`voided = true`), staff void counter. Paid money: same-shift cash is naturally excluded from expected drawer; refund of an earlier-day paid sale is **not designed** (open question).
- Profit/cost visible only with `view_cost`.
- Data scope: cashier/sales_staff see own-shift invoices; managers their outlets; owner all.
- Reprint is allowed for anyone who can see the invoice; logged.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `sales`, `sale_lines`, `sale_line_batches`, `sale_payments`, `sale_services` | see pos.md | status `completed`/`voided`; `voided_at`, `voided_by`, `void_reason` |
| `sale_voids` | id, pharmacy_id, sale_id, reason, by_user_id, approver_user_id, override_id, amount, at | prototype `sales_voids` |
| `sale_reprints` | sale_id, user_id, at | optional (or audit only) |
| `discount_overrides` | kind `void` rows when PIN used | |

Indexes: (pharmacy_id, outlet_id, sold_at desc), (pharmacy_id, invoice_no) unique, (customer_id, status), (pending_sync).

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/sales?period=today|7d|custom&from=&to=&filter=due|void|sync&method=&q=&page=` | — | paginated SaleListResource + stats (count, total, due) | sell (scoped) |
| GET | `/api/v1/pharmacy/sales/{id}` | — | SaleResource (lines, payments, services, override, returns, void, profit if `view_cost`) | sell (scoped) |
| GET | `/api/v1/pharmacy/sales/{id}/receipt` | format=thermal58|thermal80|pdf | receipt data / PDF | sell |
| POST | `/api/v1/pharmacy/sales/{id}/void` | reason, override_token? | SaleResource (`sales_voidSale`) | `void` or approved override |
| POST | `/api/v1/pharmacy/sales/sync` | — | count synced (`sales_syncPending`) — real app: device upload, see pos.md | sell |
| GET | `/api/v1/pharmacy/sales/export?…` | same filters | CSV/Excel (queued if large) | `reports` or MGMT |

## 7. Backend responsibilities (not visible on screen)
- `SaleVoidService` in one transaction: lock sale row + affected batches, insert `stock_movements` type `Void` (+qty, reason), update customer ledger (reverse due entry), flag dispensing rows, insert `sale_voids`, increment `staff_members.voids`, write audit "Void".
- Re-check void preconditions server-side (no returns, not voided, permission/override token single-use).
- Events: `SaleVoided` → listeners: recompute daily summary (`reports` queue), loyalty reversal, Care Case timeline note, notify owner if amount > threshold *(proposed)*.
- Audit: Void (invoice, reason, amount, approver), Reprint.
- Performance: list served from `sales` with covering index; stats via `daily_sales_summaries` for long ranges.

## 8. Integrations with other modules
- **POS** creates invoices; **Returns** reads lines and `returned_base_qty`; **Customers** due ledger; **Registers** dispensing rows voided; **Day close** excludes voided; **Staff performance** counts voids; **Reports/P&L** exclude voided.

## 9. Edge cases
- Void a sale with a partial return → blocked (do another return instead).
- Void a sale whose batch was since destroyed/expired → stock goes to a live batch or a new `VOID` batch; flag for stock count.
- Void an offline sale still `pending_sync` → must sync first.
- Void after day close of that day → changes a closed day's numbers (needs decision).
- Seed invoices without lines (prototype `sales_seedLines`) — real data always has lines.

## 10. Open questions
- Can a sale from a closed register session / earlier day be voided? If yes, how is the paid money refunded (cash out of today's drawer? account?) — not designed; prototype only reverses unpaid due.
- Void time limit (e.g. same day only)?
- Owner notification on every void?
- Search uses a plain substring in the prototype; real search should use invoice number exact + customer phone.

## 11. Prototype reference
- Files: `src/portals/pharmacy/Sales.jsx`, `pos/Receipt.jsx` (`receiptFromSale`).
- Actions: `sales_voidSale`, `sales_syncPending`, `recordDiscountOverride` (kind `void`) (pharmacySales.js); helper `saleLines`, `paidBy`.
- Constants: `VOID_REASONS`, `MANAGER_PIN` ('1234' demo).
- Demo: `INV-1041`…`INV-1045` today (INV-1042 Abdul Karim ৳420 Due), audit `AU-3` void INV-1038.

- **Totals exclude doctor fees (2026-11-14):** the "মোট বিক্রি" stat sums `pharmacyTotalOf` (lib/saleParts), so doctor visit fees taken at the counter are not counted as sales; when any are in the list a hint shows "ডাক্তারের ফি ৳X আলাদা". Each bill row still shows the full amount the patient paid.
- **Outlet (2026-11-14):** each outlet sees only its own bills; the owner's "সব আউটলেট" view lists all with the outlet name on each row.

## আপডেট ২০২৬-১১-২৭: কার্ড, এক সারি ট্যাব, ৫ কলাম
- কার্ড: আজকের বিক্রি (ফিল্টার মেনে) · মোট বাকি (সব তারিখ) · আজ ফেরত / বাতিল (অনুমতি + কিছু থাকলে)।
- পাতা খোলে "আজ"-এ; খুঁজলে সব তারিখে। ট্যাব: সব বিল · বাকি · ফেরত · বিক্রি বন্ধ।
- টেবিল: বিল + সময় + চিহ্ন · কাস্টমার + কর্মী · মোট + কিভাবে দিয়েছে · অবস্থা/বাকি · কাজ। `?bill=` = সেই বিলের drawer।
