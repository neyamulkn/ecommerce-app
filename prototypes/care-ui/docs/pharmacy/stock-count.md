# স্টক গণনা / Stock Count
**Portal:** Pharmacy · **Menu:** স্টক → স্টক গণনা · **Routes:** `/pharmacy/stock-count` · **Who:** MGMT, store, inventory_manager; posting needs `stock_adjust` · **Plan/add-on:** Pro (plan feature list "Stock Count, Expiry Claim"); Starter can view only (open question) · **MVP phase:** 2

## 1. What it does
Staff count the shelf — all medicines or one rack — writing packs and loose units separately ("৩ বক্স + ৭ ট্যাবলেট"). The screen shows the system quantity next to each line and highlights গরমিল (mismatch) with its value at WAC. When the count is posted, every line with a difference becomes a "Physical Count" stock adjustment (stock-movements-adjust.md). A count can be cancelled before posting; nothing changes then. Selling can continue during the count.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Start card | pick "সব ওষুধ (N)" or "তাক A-01 (N)" | "গণনা শুরু করুন" |
| Past counts list | id, rack, date/time, counted/total, "Nটি ঠিক করা হয়েছে", badge মেলানো হয়েছে / বাতিল | — |
| Active count page `গণনা CNT-…` | lines: medicine, rack, system qty, inputs (packs + loose), difference badge; toggle "শুধু গরমিল" | type counts |
| Summary stats | counted / total, গরমিল lines, value of difference | — |
| StickyBar | "গণনা বাতিল" (confirmAsk when lines are counted) · "মিলিয়ে দিন (Post)" | post |
| Post Modal | list of lines that will change, + / − totals and value | "হ্যাঁ, মিলিয়ে দিন" |

## 3. User flows
1. Night after closing: store opens স্টক গণনা → "তাক B-02" → গণনা শুরু → for Seclo 20 types 11 boxes + 4 loose → Sergel 20 matches.
2. Toggles "শুধু গরমিল" to re-check differences.
3. Post → Modal shows "Seclo 20 −6 ক্যাপসুল (৳২৯.৪০)" → confirm → adjustments ADJ-… with reason "Physical Count", note "Count CNT-…" → count status `posted`, `adjusted = N`.
4. Offline-oversell alert "স্টক মেলান — Napa 500" → opens a count for that medicine/rack.

## 4. Business rules
- One open count per outlet per scope (rack or all) at a time.
- Count is entered as `packs × top_pack_base + loose` in base units; empty = not counted (ignored at post).
- **System quantity snapshot**: at start, store `system_base` per line **and the last movement id**. At post, `difference = counted − (system_at_count_time)`, where system at count time = snapshot + movements on that medicine between start and the moment the line was counted (each line stores `counted_at`). This keeps sales during counting from showing as false গরমিল.
- What counts as "system": sellable + expired stock physically on the shelf (expired still occupies the shelf); quarantined stock is counted separately (excluded) — see open questions. Batch-level count optional: MVP counts per medicine; difference is applied FEFO (negative) or to the latest-expiry active batch (positive).
- Posting requires `stock_adjust`; differences above a threshold (value > ৳ setting or > X% of stock) need manager PIN (`PinModal`, audit).
- Posted counts are immutable; to fix, start a new count.
- Cancelling a count with counted lines asks "গণনা বাতিল করবেন?" — stock never changes on cancel.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `stock_counts` | `id`, `pharmacy_id`, `outlet_id`, `number` (CNT-…), `scope` (all/rack), `rack_id` null, `status` (open/posted/cancelled), `started_by`, `started_at`, `start_movement_id`, `posted_by`, `posted_at`, `adjusted_lines`, `value_diff` | unique open per `(outlet_id, scope, rack_id)` (partial index) |
| `stock_count_lines` | `id`, `stock_count_id`, `pharmacy_medicine_id`, `batch_id` null, `system_base_at_start`, `counted_base` null, `counted_at`, `counted_by`, `system_base_at_count`, `difference_base`, `adjustment_id` null | index `(stock_count_id, pharmacy_medicine_id)` |
Relations: posting creates `stock_adjustments` (reason `physical_count`, `stock_count_id`) → `stock_movements`.

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/stock-counts` | `status` | list | `stock.view` |
| POST | `/api/v1/pharmacy/stock-counts` | `outlet_id`, `rack_id` or `scope=all` | `StockCountResource` with lines | `stock.count` — `stk_startCount` |
| PATCH | `/api/v1/pharmacy/stock-counts/{id}/lines/{medicineId}` | `packs`, `loose` (or `counted_base`), `batch_id?` | line with difference | `stock.count` — `stk_setCountLine` |
| POST | `/api/v1/pharmacy/stock-counts/{id}/preview-post` | — | lines to adjust, value | `stock_adjust` |
| POST | `/api/v1/pharmacy/stock-counts/{id}/post` | `pin?`, `reason?` | `{ adjustments: n, value_diff }` | `stock_adjust` (+ PIN over threshold) — `stk_postCount` |
| POST | `/api/v1/pharmacy/stock-counts/{id}/cancel` | — | `StockCountResource` | `stock.count` — `stk_cancelCount` |

## 7. Backend responsibilities (not visible on screen)
- `StockCountService::start()` snapshots `stock_levels` + `start_movement_id`; `setLine()` stores `system_base_at_count` (snapshot + Σ movements since start up to now); `post()` in one transaction: lock the count row (`FOR UPDATE`, status must be `open`), for each line with difference call `AdjustmentService::create(reason=physical_count)` (which uses `StockLedger` with batch locks), mark lines, set status `posted`.
- Idempotency key on post (double-tap safe).
- Policies: `StockCountPolicy@start/update` (`stock.count`: INVENTORY roles), `@post` (`stock_adjust`).
- Jobs: none required; large counts (> 2,000 lines) post via `PostStockCount` job (queue `default`) with progress.
- Events: `StockCountPosted` → owner notification "গণনা CNT-… মেলানো হয়েছে — গরমিল ৳…"; offline-oversell alerts for counted medicines → `done`.
- Audit: start, cancel, post (lines + value), PIN approver.
- Performance: lines inserted in bulk; lines page paginated by rack.

## 8. Integrations with other modules
- Stock movements & adjustments (post), Stock (levels), POS offline sync alerts (`sales_stockAlerts` → "তাক গুনে ঠিক করুন"), Catalog racks, Reports (shrinkage / গরমিল report).

## 9. Edge cases
- Medicine added to the rack after the count started → not in lines; "লাইন যোগ করুন" option (adds with current snapshot).
- Two staff counting the same rack on two phones → last write wins per line; show `counted_by`.
- Count left open for days → banner "CNT-… ৩ দিন খোলা"; auto-cancel after N days (setting).
- Network loss mid-count → inputs cached on device and re-sent.

## 10. Open questions
- Count per batch (batch no + expiry on each line) for DGDA accuracy, or per medicine (prototype)?
- Should expired and quarantined units be counted as part of the line or in separate fields?
- Threshold for manager PIN at post (value / %)?
- Stock count on Starter plan — allowed read-only, or locked?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/StockCount.jsx`.
- Actions: `stk_startCount({rack})`, `stk_setCountLine(countId, medicineId, counted)`, `stk_postCount(countId)`, `stk_cancelCount(countId)` (pharmacyStock).
- State: `stk_counts` `{ id, at, rack, status: open|posted|cancelled, lines:[{ medicineId, system, counted }], postedAt, adjusted }`.
- Prototype gaps: `system` includes expired batches; post compares the count with **current** stock (not the snapshot), so sales made during the count become false variances although the subtitle says selling can continue; differences are applied per medicine with `takeFrom` (incl. expired) / latest batch.
