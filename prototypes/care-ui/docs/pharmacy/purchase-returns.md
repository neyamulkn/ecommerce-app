# সাপ্লায়ারকে ফেরত / Purchase Returns
**Portal:** Pharmacy · **Menu:** কেনা → পারচেজ ফেরত · **Routes:** `/pharmacy/purchase-returns` (also opened from Purchase History "ফেরত" and Stock dead-stock "সাপ্লায়ারকে ফেরত") · **Who:** MGMT, store, purchase_manager (`PURCHASE`) · **Plan/add-on:** all plans · **MVP phase:** 2

## 1. What it does
Sends wrong, broken, excess, near-expiry or mis-priced goods back to the supplier from a specific batch. The batch quantity falls (movement "Purchase Return") and the supplier's বাকি falls by the returned value at purchase cost. A return can start from a purchase bill (its batches listed first) or from any batch. Expiry-driven returns for credit notes use Expiry Claims / ফেরত চালান instead (expiry-claims.md).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| List | ChipTabs সব / গত ৭ দিন / গত ৩০ দিন, search; rows: PRT id, date, supplier, medicine, batch, qty, value, reason | নতুন ফেরত |
| Return Modal "সাপ্লায়ারকে ফেরত" | Segmented "কেনার বিল থেকে" / "ব্যাচ থেকে"; purchase picker; batch picker (matching batch no first); qty + unit; reason (ভুল ওষুধ এসেছে · ভাঙা / ড্যামেজ · মেয়াদ কাছাকাছি · অতিরিক্ত অর্ডার · দাম মেলেনি); value preview | ফেরত দিন |

## 3. User flows
1. Store finds broken Napa Extra strips from PUR-1931 → পারচেজ ফেরত → নতুন ফেরত → কেনার বিল থেকে → PUR-1931 → batch NX2402 → 50 Tablet → "ভাঙা / ড্যামেজ" → confirm → PRT-… created, stock −50, supplier due −৳105, toast "ফেরত গেছে, সাপ্লায়ারের দেনা ৳105 কমেছে".
2. Connected supplier sees the return in its portal and confirms pickup / credit; local supplier gets a printable return note.

## 4. Business rules
- Qty ≤ current batch qty (sellable + expired on that batch; quarantined units are returned via challan instead).
- Value = qty × the batch's own `cost_per_base` (what we paid incl. free-goods dilution), not WAC, not MRP; rounded to 2 decimals.
- When started from a purchase, the supplier is the purchase's supplier and the batch must belong to that purchase (or same medicine); from a batch, supplier = batch `supplier_id` or chosen.
- Return reduces supplier balance via a **ledger credit entry**; if the purchase was already fully paid the balance may go negative (supplier owes us / refund) — never clamped to 0.
- Return reasons are a fixed list (+ "অন্য" with note). "মেয়াদ কাছাকাছি" hints to use Expiry Claims if the supplier issues credit notes.
- Status (for connected suppliers): `sent → acknowledged → credited | disputed`; local suppliers: `sent` = final.
- WAC is not changed by a return (outgoing at batch cost); profit reports treat the difference between batch cost and WAC as a cost adjustment (open question).
- Controlled medicines returned → controlled register outflow row.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `purchase_returns` | `id`, `pharmacy_id`, `outlet_id`, `number` (PRT-12), `supplier_id`, `purchase_id` null, `reason`, `note`, `total_value`, `status` (sent/acknowledged/credited/disputed), `created_by`, `at` | tenant scope |
| `purchase_return_lines` | `purchase_return_id`, `pharmacy_medicine_id`, `batch_id`, `batch_no`, `expiry_date`, `unit_code`, `qty`, `qty_base`, `cost_per_base`, `value` | MVP UI = one line; API allows many |
| `supplier_ledger_entries` | `kind = return`, `amount` negative, `ref` purchase_return | see suppliers.md |
| `stock_movements` | `type = purchase_return` | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/purchase-returns` | `days`, `q`, `supplier_id` | `PurchaseReturnResource[]` | `purchase.view` |
| GET | `/api/v1/pharmacy/purchases/{id}/returnable-batches` | — | batches with returnable qty | `purchase.return` |
| POST | `/api/v1/pharmacy/purchase-returns` | `supplier_id`, `purchase_id?`, `reason`, `note`, `lines[{batch_id, unit_code, qty}]`, `idempotency_key` | `PurchaseReturnResource` | `purchase.return` — `stk_purchaseReturn` |
| GET | `/api/v1/pharmacy/purchase-returns/{id}/pdf` | — | return note PDF | `purchase.view` |
| (supplier portal) POST | `/api/v1/supplier/purchase-returns/{id}/ack` | `status`, `note` | resource | supplier |

## 7. Backend responsibilities (not visible on screen)
- `PurchaseReturnService::create()` — FormRequest validates qty vs batch, supplier match; one transaction: lock batch rows + supplier row; `StockLedger::outBatch(type=purchase_return)`; compute value from batch cost; insert return + lines; `SupplierLedger::credit(kind=return)`.
- Policies: `PurchaseReturnPolicy@create` (`purchase.return` → PURCHASE roles).
- Events: `PurchaseReturned` → connected supplier notification; low/out stock checks via `StockMovementRecorded`.
- Jobs: none (PDF generated on demand, cached).
- Audit: return created (supplier, value, reason, lines), supplier ack/dispute.

## 8. Integrations with other modules
- Purchase History (start from bill), Stock (batch qty, dead-stock button), Suppliers (ledger, statement "returns" column), Expiry claims (alternative for credit-note returns), Supplier portal (ack), Reports (purchase return report).

## 9. Edge cases
- Batch partly sold after the bill → returnable = remaining qty.
- Return of goods received by GRN with a discrepancy already open → link to the discrepancy instead of double credit.
- Supplier disputes the return value → status `disputed`; owner adjusts with a ledger correction.
- Returning more than bought from that purchase (stock mixed from two bills with same batch) → cap at purchase line qty when started from a bill.

## 10. Open questions
- Should returns require supplier acknowledgement before the due falls (connected suppliers)?
- Value at batch cost vs supplier-agreed rate (e.g. invoice rate without free-goods dilution)?
- Allow multi-line returns in the UI (MVP is one line per return)?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/PurchaseReturns.jsx` (list + Modal with "কেনার বিল থেকে" / "ব্যাচ থেকে").
- Action: `stk_purchaseReturn({ batchId, baseQty, reason, supplierId, purchaseId })` (pharmacyStock).
- State: `stk_purchaseReturns` (PRT-12 Napa Extra NX2402 50 Tablet ৳105), `RETURN_REASONS`, `purchases`, `stk_pastPurchases`.
- Prototype gap: supplier due is decremented with `Math.max(0, …)`, so a return after full payment loses the refund owed.
