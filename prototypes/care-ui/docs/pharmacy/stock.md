# স্টক কন্ট্রোল সেন্টার / Stock Control Center
**Portal:** Pharmacy · **Menu:** স্টক → স্টক কন্ট্রোল সেন্টার (bottom nav "স্টক") · **Routes:** `/pharmacy/stock` (`?tab=all|low|out|expiring|reorder|expired|quarantine|dead`) · **Who:** MGMT, store, inventory_manager (`INVENTORY`); cost/value columns only with `view_cost` · **Plan/add-on:** all plans (sell-on-network = Pro) · **MVP phase:** 1 (dead stock, liquidation = 2)

## 1. What it does
One screen that answers "কোন ওষুধ কতটা আছে, কোনটা কম, কোনটা মেয়াদ শেষের পথে". It lists every catalog medicine with live stock (sellable base units, shown as "৪ বক্স + ২ স্ট্রিপ"), FEFO-sorted batches, stock value at WAC, and filter tabs: all, low (≤ reorder), out, expiring (30 / 31–60 / 61–90 day buckets), reorder suggestions (one PO per supplier), expired, বিক্রি বন্ধ (quarantine), and বিক্রি হচ্ছে না (dead stock 60+/90+ days). From a batch the user can push "আগে বিক্রি করুন" (sell-first with a capped discount) to POS, move stock to বিক্রি বন্ধ, release it (আবার বিক্রি চালু), destroy it (DGDA destruction register), or list dead stock on the Stock Network.

This doc also defines the **stock model** every other stock module uses.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Quick links row | স্টক ঠিক করুন · স্টক গণনা · ট্রান্সফার · স্টকের হিসাব · কেনা · তাক | navigate |
| ChipTabs (max 4 + "আরও ফিল্টার") | all / low / out / expiring / reorder / expired / quarantine / dead with counts | filter |
| Sell-first banner | active "আগে বিক্রি করুন" pushes (medicine · batch · % ছাড়) | বন্ধ |
| Medicine rows | stock text, status badge (ঠিক আছে / কম / শেষ), batches (batch, expiry, qty), value | request / sell-first / বিক্রি বন্ধ |
| Expiring tab (`data-tour="stock-expiry-buckets"`) | bucket chips with value at risk; batch cards | আগে বিক্রি করুন · বিক্রি বন্ধ · ক্লেইম · ফেরত |
| Reorder tab | CheckRows: suggested qty in top pack, waiting customers, supplier | "Nটি ওষুধের অর্ডার বানান" (StickyBar) |
| Quarantine tab (`QuarantineList`) | held rows: reason, batch, expiry, value | আবার বিক্রি চালু · ধ্বংস (method + witness) · সাপ্লায়ারকে ফেরত |
| Dead-stock tab | 60+/90+ days, আটকে থাকা টাকা, listing status | অন্য ফার্মেসিতে বিক্রি করুন · সাপ্লায়ারকে ফেরত · অন্য আউটলেটে · আর কিনবেন না |
| `SellFirstSheet` / `QuarantineSheet` / `LiquidateSheet` (Popover/Drawer) | % ছাড়; qty + reason + note; qty + % off MRP + valid days | সেভ |

## 3. User flows
1. **Low stock → order**: স্টক → "আবার কিনতে হবে" → rows pre-selected → "অর্ডার বানান" → one draft PO per supplier (preferred supplier for the company first) → `/pharmacy/purchase-orders?tab=po`.
2. **Near expiry**: notification "৩টা ব্যাচের মেয়াদ ৩০ দিনের মধ্যে" → expiring tab → Ceevit CV2311 (26 days) → "আগে বিক্রি করুন" 5% → POS shows the banner and FEFO already picks that batch.
3. **Damaged strips**: batch → "বিক্রি বন্ধ রাখুন" → qty 15 Tablet, reason "ভাঙা / ভেজা" → stock leaves sellable, quarantine row `held`.
4. **Quarantine decision**: বিক্রি বন্ধ tab → release (only if not expired) / destroy (method, witness) / add to supplier return challan (expiry-claims.md).
5. **Dead stock**: বিক্রি হচ্ছে না → "অন্য ফার্মেসিতে বিক্রি করুন" → qty, % off MRP, valid 15 days → listing visible to nearby pharmacies (stock-network.md).

## 4. Business rules
- Wording: reorder level reads "N-এর নিচে নামলে অর্ডার দিন" (not "এর কমে কিনুন", which reads like a price). The money column is "স্টকের মূল্য" (stock value at cost), not "দাম".
- **Base units only.** All quantities are integers of the smallest unit; display converts with the current pack version.
- **Sellable stock** = Σ `batches.qty_base` where `status = active` and `expiry_date ≥ today` (outlet scope). Expired and quarantined stock is never sellable and never counted in "stock" or "low".
- **Stock only changes through a movement.** Every change writes an append-only `stock_movements` row (signed qty, type, ref, batch, user). No screen edits a quantity directly.
- **Stock-in sources** (each creates or tops up a batch with batch no + expiry): purchase, goods receive (GRN), opening stock import, transfer in, inter-pharmacy in (P2P), sale return (good condition), quarantine release, positive adjustment. Owner rule "stock rises only via purchase/GRN" applies to *new goods*; the others are corrections/returns and need their own permission (see §10).
- **FEFO**: sales, transfers out, P2P out, doctor orders take from the earliest-expiry non-expired active batch first and may split across batches. Batch override at POS needs `batch_change`.
- **WAC**: on every stock-in with a cost, `wac = (have × wac + in_qty × in_cost) / (have + in_qty)` where `have` = sellable qty before the stock-in. Profit/COGS everywhere use WAC; batches keep their own cost for traceability.
- **Status** (derived): `out` if stock ≤ 0, `low` if ≤ `reorder_level_base`, else `ok`.
- **Expiry buckets**: 0–30, 31–60, 61–90 days; alert window `inventory.expiry_alert_days` (default 90); notification at ≤ 30 days.
- **Sell-first**: discount ≤ medicine `max_discount_pct`; one active push per batch; auto-stops when the batch is empty, expired, or fully quarantined.
- **Quarantine**: moving to বিক্রি বন্ধ reduces the batch (movement `quarantine`); release only if not expired (movement `quarantine_release`, WAC re-applied at the quarantined cost); destroy writes the DGDA destruction register (method from list, witness required); "to supplier" links to a return challan.
- **Reorder suggestion**: `need = max(0, reorder × 2 − stock) + waiting request qty`; suggest `ceil(need / top_pack_base)` top packs; supplier = preferred for the company → any supplier for the company → first supplier.
- **Dead stock**: days since last `sale` movement ≥ 60 (or 90); value at WAC of sellable stock.
- **Outlet scope**: data is per `outlet_id`; owner/co-owner can see "all outlets" (session scope rules).
- Settings: `inventory.fefo`, `inventory.batch_mandatory`, `inventory.block_expired_sale`, `inventory.reorder_auto`, `pos.negative_stock = false` (never sell below zero online; offline oversell becomes a "স্টক মেলান" alert).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `batches` | `id`, `pharmacy_id`, `outlet_id`, `pharmacy_medicine_id`, `batch_no`, `expiry_date`, `qty_base` int, `cost_per_base` decimal(12,4), `mrp_per_base` decimal(12,4), `status` (active/depleted/expired), `supplier_id` null, `source_type` (purchase/grn/opening/transfer/p2p/return/adjustment), `source_id`, `received_at` | unique `(outlet_id, pharmacy_medicine_id, batch_no, expiry_date)`; index `(outlet_id, pharmacy_medicine_id, expiry_date)` for FEFO; `qty_base ≥ 0` check |
| `stock_movements` | `id`, `pharmacy_id`, `outlet_id`, `pharmacy_medicine_id`, `batch_id`, `qty_base` signed, `type` (sale, sale_return, void, purchase, goods_receive, opening_stock, adjustment, purchase_return, expiry_claim, return_challan, transfer_out, transfer_in, quarantine, quarantine_release, network_sale, p2p_out, p2p_in, doctor_order, online_order), `ref_type`, `ref_id`, `reason`, `unit_cost`, `balance_after` (medicine, outlet), `user_id`, `device_id`, `at` | append-only (no update/delete); index `(outlet_id, pharmacy_medicine_id, at)`, `(ref_type, ref_id)` |
| `stock_levels` (cache) | `outlet_id`, `pharmacy_medicine_id`, `sellable_base`, `expired_base`, `quarantined_base`, `value_wac`, `last_sale_at`, `updated_at` | maintained in the same transaction as movements; rebuildable from movements |
| `quarantine_items` | `id`, `pharmacy_id`, `outlet_id`, `number` (QR-101), `batch_id`, `pharmacy_medicine_id`, `batch_no`, `expiry_date`, `qty_base`, `cost_per_base`, `reason`, `note`, `ref_type`/`ref_id` (sale return, batch), `status` (held/supplier/disposed/released), `challan_id`, `decided_by`, `decided_at` | |
| `destruction_register` | `id`, `pharmacy_id`, `number` (DST-3), `quarantine_item_id`, `pharmacy_medicine_id`, `batch_no`, `expiry_date`, `qty_base`, `value`, `method`, `witness`, `at`, `by` | DGDA register, never deleted |
| `sell_first_pushes` | `id`, `pharmacy_id`, `batch_id`, `pharmacy_medicine_id`, `disc_pct`, `active`, `created_by`, `stopped_at` | unique active per batch |
| `stock_alerts` | `id`, `pharmacy_id`, `outlet_id`, `kind` (offline_oversell, short_expiry, expiring, low, out), `pharmacy_medicine_id`, `batch_id`, `ref`, `qty_base`, `status` (open/done), `at` | feeds notifications |
| `inventory_settings` | `pharmacy_id`, `fefo`, `expiry_alert_days`, `short_expiry_months`, `batch_mandatory`, `block_expired_sale`, `reorder_auto`, `negative_stock` | part of settings |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/stock` | `outlet_id`, `tab`, `q`, `bucket`, `dead_days` | `StockRowResource[]` (medicine, sellable_base, text, status, batches[], value if `view_cost`) | `stock.view` |
| GET | `/api/v1/pharmacy/stock/summary` | `outlet_id` | counts per tab, value at risk per bucket | `stock.view` |
| GET | `/api/v1/pharmacy/stock/reorder-suggestions` | `outlet_id` | rows with `suggest_qty`, `unit`, `supplier_id`, `waiting_base` | `stock.view` |
| POST | `/api/v1/pharmacy/stock/reorder-suggestions/to-po` | `medicine_ids[]` | `{ purchase_order_ids[] }` (draft POs per supplier) | `purchase.create` |
| POST | `/api/v1/pharmacy/batches/{id}/sell-first` | `disc_pct` | `SellFirstResource` | `stock.manage` — `stk_setSellFirst` |
| DELETE | `/api/v1/pharmacy/sell-first/{id}` | — | 204 | `stock.manage` — `stk_stopSellFirst` |
| POST | `/api/v1/pharmacy/batches/{id}/quarantine` | `qty_base`, `reason`, `note` | `QuarantineResource` | `stock_adjust` — `stk_quarantine` |
| GET | `/api/v1/pharmacy/quarantine` | `status` | list | `stock.view` |
| POST | `/api/v1/pharmacy/quarantine/{id}/release` | — | `QuarantineResource` | `stock_adjust` — `stk_releaseQuarantine` |
| POST | `/api/v1/pharmacy/quarantine/{id}/destroy` | `method`, `witness`, `ref` | `DestructionResource` | `stock_adjust` — `stk_destroy` |
| GET | `/api/v1/pharmacy/stock/dead` | `days` (60/90) | rows + locked value | `stock.view` |
| POST | `/api/v1/pharmacy/medicines/{id}/stop-buying` | `on` | 204 | `stock.manage` (prototype "আর কিনবেন না" is demo-only) |

## 7. Backend responsibilities (not visible on screen)
- **`StockLedger` service** (the only writer of `batches` + `stock_movements` + `stock_levels`): `in(batchSpec, qty, cost, ref)`, `outFefo(medicine, qty, ref)`, `outBatch(batch, qty, ref)`, `move(batch → quarantine)`. Every method runs inside the caller's DB transaction, `SELECT … FOR UPDATE` on the candidate batches (ordered by `expiry_date, id` to avoid deadlocks) and the `stock_levels` row, and throws `InsufficientStock` instead of silently shorting.
- **WAC** recalculated inside `in()` under the `pharmacy_medicines` row lock; writes `medicine_cost_history`.
- **Derived values** (status, buckets, dead days, reorder suggestion) computed server-side; client never sends them.
- **Policies**: `StockPolicy@view` (INVENTORY roles + pharmacist read), `@manage`, `@adjust` (`stock_adjust` perm). Cost/value fields stripped from Resources without `view_cost`.
- **Scheduler** (Asia/Dhaka):
  - `stock:expire-batches` daily 00:05 — batches past expiry → `status=expired`, excluded from sellable; stop sell-first pushes; create `stock_alerts(kind=expired)`; optional auto-quarantine (setting).
  - `stock:expiry-alerts` daily 08:00 — batches entering ≤ 30 / ≤ 60 / ≤ 90 days → in-app + owner SMS digest (queue `notifications` / `sms`).
  - `stock:reorder-suggestions` daily 07:00 when `reorder_auto` — compute suggestions, notify purchase_manager/owner "Nটা ওষুধ কম স্টকে".
  - `stock:dead-stock-flags` weekly Sat 07:00 — refresh `last_sale_at`, flag 60/90-day items, owner summary.
  - `stock:rebuild-levels` nightly 03:00 — verify `stock_levels` against Σ movements; mismatch → `stock_alerts` + Sentry.
  - `network:sync-availability` every 15 min — publish shared availability (stock-network.md).
- **Events**: `StockMovementRecorded` (low/out threshold crossed → `LowStockReached` / `OutOfStock` → notify; waiting requests for that medicine → "মাল এসেছে" when stock-in), `BatchQuarantined`, `QuarantineReleased`, `StockDestroyed` (register), `SellFirstStarted` (POS banner via broadcast).
- **Audit**: quarantine, release, destroy, sell-first start/stop, stop-buying.
- **Performance**: list endpoint reads `stock_levels` + a single batches query (no per-row N+1); FEFO index; movement table partitioned by month or archived after 24 months (keep aggregates).

## 8. Integrations with other modules
- Writers: POS (sale, void), Returns, Purchase, GRN, Opening import, Adjustments, Stock Count, Transfers, Expiry claims/challans, Purchase returns, Stock Network (P2P, liquidation), Doctor orders, Online orders.
- Readers: POS (availability, FEFO, sell-first banner, rack), Dashboard, Reports, DGDA registers, Requests (waiting), Care Desk (OTC stock), Rx Inbox (stock check), Stock Network (shared availability).
- Notifications bell: low / out / 30-day expiry / offline oversell "স্টক মেলান".

## 9. Edge cases
- Concurrent sale of the last strip on two counters → second transaction waits on the batch lock and gets `InsufficientStock` → POS shows "স্টক শেষ — কাছের ফার্মেসি দেখুন".
- Offline sale synced after stock ran out → movement allowed to drive the medicine to 0 (never negative); the remainder becomes `stock_alerts(kind=offline_oversell, short)` → owner counts the shelf.
- Batch expires today while in a held cart → payment re-validates; line moves to the next FEFO batch or fails.
- Release of a quarantined row whose original batch row is depleted → reuse batch by (batch_no, expiry) or recreate it.
- Multi-outlet: transfer in-transit stock is not sellable anywhere (see transfers.md).

## 10. Open questions
- Should positive adjustments / count gains be blocked (owner rule "stock only rises via purchase/GRN") or allowed with owner OTP? Prototype allows them (`ADJ_REASONS` includes Opening, Physical Count, Correction).
- Auto-quarantine expired batches nightly, or only flag them?
- Dead-stock threshold per category (seasonal items)?
- "আর কিনবেন না" — block purchase entry or only warn?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/Stock.jsx`; sheets/lists `src/portals/pharmacy/P2_StockActions.jsx` (`QuarantineSheet`, `SellFirstSheet`, `LiquidateSheet`, `LiquidationList`, `QuarantineList`); `src/lib/stock.js` (`applyWac`); `src/mock/store.jsx` (`deductFefo`, `stockOf`, `stockStatus`).
- Actions: `stk_setSellFirst`, `stk_stopSellFirst`, `stk_quarantine`, `stk_releaseQuarantine`, `stk_destroy`, `stk_listLiquidation` (pharmacyStock); `createPO` (shared); `addRequest` (store).
- State: `batches` (`src/mock/data.js`, e.g. 102 Napa NP2311 48 days, 111 Bislol BS2312 expired, 119 Ceevit CV2311 26 days), `movements`, `stk_movementHistory`, `sales_quarantine` (QR-101), `stk_destruction` (DST-3), `stk_sellFirst`, `stk_lastSold`, `stk_settings.inventory`, `sales_stockAlerts`.
- Tour id: `stock-expiry-buckets`.
- Prototype gaps: `takeFrom` (adjust/claims/returns) includes expired batches while `deductFefo` skips them; several stock-ins invent batch numbers/expiry (`ADJ…` +365 d, `TR…` +400 d, `NW…` +365 d, `RET…` +180 d) and skip WAC.

- **All outlets view (2026-11-14):** owner / co-owner on "সব আউটলেট" see `AllOutletStock` — medicines × outlets side by side, total, red = none / amber = below reorder (shops only), "X-এ কম — Y থেকে ট্রান্সফার" link, filter "কোথাও কম". A single outlet sees only its own batches. See cross/tenancy-multi-outlet §12.

## আপডেট ২০২৬-১১-১৪ — মেয়াদের আগে বিক্রি হবে কি না

- মেয়াদ-কাছে ব্যাচ কার্ডে শেষ ৩০ দিনের বিক্রির গতি (FEFO মেনে) দেখে: "মেয়াদের আগে বিক্রি হবে ~X — ~Y পড়ে থাকবে (৳)" বা "আগেই শেষ হয়ে যাবে" (`perDayOf`, `expiryRisk` in Stock.jsx)। আগেভাগে ছাড়/ফেরত/নেটওয়ার্কে দেওয়ার সিদ্ধান্ত।
- **রিকল (RecallAlert.jsx):** ওই ব্যাচ যাঁরা কিনেছেন (বিক্রির movement → বিল → কাস্টমার ফোন / dispensing register) তাঁদের তালিকা + এক ট্যাপে "খাবেন না, দোকানে আনুন" SMS (kind 'recall')।

- **Expired link (2026-11-15):** the মেয়াদ শেষের পথে tab links to the list of already-expired / returned / destroyed medicines (`/pharmacy/expiry-claims?list=1`). Expiry reminders come step by step in the bell (see expiry-claims.md).

- **বিক্রির গতি tab (2026-11-15):** next month's season (tick → আগাম অর্ডার per supplier), fast sellers running out, and every medicine by speed (বেশি / মাঝারি / কম / বিক্রি নেই) with "দিনে ~X", stock and days left. See pharmacy/automation.md §Demand plan.
