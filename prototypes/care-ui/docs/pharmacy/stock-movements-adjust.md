# স্টকের হিসাব ও স্টক ঠিক করুন / Stock Movements & Adjustments
**Portal:** Pharmacy · **Menu:** স্টক → স্টক মুভমেন্ট (স্টকের হিসাব) · অ্যাডজাস্টমেন্ট (স্টক ঠিক করুন) · **Routes:** `/pharmacy/movements`, `/pharmacy/adjustments` · **Who:** movements = INVENTORY roles (+ accountant read via reports); adjustments menu needs `stock_adjust` (default ON for Owner, Co-owner, GM, Branch manager, Manager, Inventory manager, Store) · **Plan/add-on:** all plans · **MVP phase:** 1

## 1. What it does
**স্টকের হিসাব** is the read-only ledger that explains every stock number: each in/out with type (বিক্রি, কেনা, মাল বুঝে নেওয়া, ফেরত, স্টক ঠিক করা, ট্রান্সফার, বিক্রি বন্ধ, ক্লেইম …), reference document, batch, signed quantity and time, with filters and Excel export. **স্টক ঠিক করুন** is the only manual way to change stock: pick medicine → batch → + or − → quantity in any unit → mandatory reason (Physical Count, Damage, Lost, Correction, Expired, Opening) + note. Every adjustment writes a movement and an audit row, and is permission-gated.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Medicine drawer → ইতিহাস | the same rows for one medicine as a day-by-day timeline + price changes — [medicine-timeline.md](medicine-timeline.md) | টেবিলে পুরো খাতা → this page `?med=` |
| Movements page | Stats (lines / এসেছে / গেছে), filters: medicine, type, ref/batch search | এক্সপোর্ট |
| Movement row | type badge (tone per type), ref (INV-1043, PUR-1931, ADJ-21 …), batch, qty "+২০ বক্স / −১৫ ট্যাবলেট", time | open ref |
| Adjustment form card | permission banner (অনুমতি আছে / নেই), medicine, batch (FEFO list or "নতুন ব্যাচ" for opening/plus), +/− Segmented, unit + qty, reason, note | সেভ |
| Adjustment history | filter by reason ChipTabs; count of + adjustments | — |

## 3. User flows
1. **Damage**: store → স্টক ঠিক করুন → Ceevit 250 → batch CV2402 → − → 15 Tablet → reason Damage → note "স্ট্রিপ ভিজে গেছে" → save → ADJ-… , movement −15, audit "Stock adjustment Ceevit 250 −15 (Damage)".
2. **Found extra stock** (Correction +): needs reason + note + manager PIN when value > threshold.
3. **Opening of a fresh batch**: + → "নতুন ব্যাচ" → batch no + expiry → qty + cost (required) → creates batch (prefer the Opening Stock import page for many rows).
4. **Explain a number**: owner sees Napa stock dropped → স্টকের হিসাব → filter Napa 500 → sees INV-… sales and ADJ-… → taps ref.

## 4. Business rules
- Reason is mandatory; note mandatory for `lost`, `correction`, and any + adjustment.
- `qty > 0`, integer base units after conversion; a − adjustment on a batch cannot exceed that batch's qty (`over` check); without a batch, − applies FEFO over non-expired batches first, then expired (for `expired` reason: expired batches only).
- + adjustments on an existing batch reuse its cost (no WAC change); + on a new batch requires batch no, expiry ≥ today and `cost_per_base` → WAC applies. Never invent batch numbers or expiry dates server-side.
- `expired` reason should route to quarantine/claim instead (UI hint); a direct − Expired is a write-off (loss account).
- Permission `stock_adjust` (sensitive). Above value threshold (setting, e.g. ৳১,০০০) or any + adjustment by non-owner → manager PIN / owner OTP; approver stored.
- Adjustments are immutable; a mistake is fixed by an opposite adjustment (reason Correction, `reverses_adjustment_id`).
- Movements are append-only; "export" respects outlet scope and date range (max 12 months per file).
- Movement type labels come from the glossary (স্টকের হিসাব, স্টক ঠিক করা — never "সমন্বয়" / "আসা-যাওয়া").

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `stock_movements` | see stock.md | append-only ledger; this page reads it |
| `stock_adjustments` | `id`, `pharmacy_id`, `outlet_id`, `number` (ADJ-21), `pharmacy_medicine_id`, `direction` (+/−), `qty_base` signed (applied), `reason` (physical_count/damage/lost/correction/expired/opening), `note`, `stock_count_id` null, `reverses_adjustment_id` null, `value_wac`, `created_by`, `approved_by` null, `approval_method` (pin/otp) null, `at` | tenant + outlet scope; index `(pharmacy_id, at)`, `(reason)` |
| `stock_adjustment_lines` | `stock_adjustment_id`, `batch_id`, `qty_base` | one adjustment may touch several batches (FEFO) |
| `movement_exports` | `id`, `pharmacy_id`, `filters` json, `file_id`, `status`, `requested_by` | async export |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/stock-movements` | `outlet_id`, `medicine_id`, `type`, `q` (ref/batch), `from`, `to`, cursor | `StockMovementResource[]` + totals in/out | `stock.view` |
| POST | `/api/v1/pharmacy/stock-movements/export` | same filters | `{ export_id }` → notification with file | `stock.view` (+ `reports.export`) |
| GET | `/api/v1/pharmacy/stock-adjustments` | `reason`, `from`, `to` | `StockAdjustmentResource[]` | `stock.view` |
| POST | `/api/v1/pharmacy/stock-adjustments` | `medicine_id`, `batch_id?` or `new_batch{batch_no, expiry, cost_per_base}`, `direction`, `unit_code`, `qty`, `reason`, `note`, `pin?` | `StockAdjustmentResource` | `stock_adjust` — `stk_adjust` |
| POST | `/api/v1/pharmacy/stock-adjustments/{id}/reverse` | `note` | new adjustment | `stock_adjust` |

## 7. Backend responsibilities (not visible on screen)
- `AdjustmentService::create()` — FormRequest (`StoreStockAdjustmentRequest`) validates reason/note/qty/batch; converts unit → base (`UnitConverter`); checks permission + threshold → requires PIN/OTP (`ManagerApprovalService`); one DB transaction: `StockLedger::outBatch/outFefo/in` with row locks, insert adjustment + lines, `stock_levels` update, value at WAC.
- Server is authoritative for "who did it" (session user), not a client "by" field (prototype demo selector "কে করছেন").
- Policies: `StockAdjustmentPolicy@create` (`stock_adjust`), `@reverse`.
- Jobs: `ExportStockMovements` (queue `reports`) → Excel file → notification.
- Events: `StockAdjusted` → low/out checks (via `StockMovementRecorded`), owner alert when value > threshold ("আজ ৳… স্টক ঠিক করা হয়েছে"), daily owner summary includes adjustment total.
- Audit: every adjustment (who, approver, before/after qty, value, reason, note); reversals linked.
- Performance: movement list uses cursor pagination on `(outlet_id, at desc, id)`; never COUNT(*) over the full table — totals from the filtered window only.

## 8. Integrations with other modules
- Created by: Stock Count post (reason physical_count), offline oversell resolution, Requests? (no).
- Feeds: Stock levels, Reports (shrinkage, loss by reason), Profit & Loss (write-offs = loss), DGDA registers (controlled-drug ledger must show adjustments of controlled medicines), Dashboard alerts.
- Movement refs link to: POS invoices, purchases, GRN/POs, returns, transfers, claims, challans, P2P, doctor orders, online orders.

## 9. Edge cases
- Adjusting a controlled medicine → extra pharmacist confirmation + controlled register row.
- − adjustment racing a POS sale on the same batch → batch lock serializes; second one fails with "স্টকে এত নেই".
- Adjustment on a batch at another outlet → rejected (outlet scope).
- Export of > 100k rows → split by month.

## 10. Open questions
- Allow + adjustments at all for non-owners, or require owner OTP every time (owner rule "stock only rises via purchase/GRN")?
- Value threshold for PIN — tenant setting default?
- Should "Expired" adjustments be removed in favour of quarantine → destruction / claim only?

## 11. Prototype reference
- Screens: `src/portals/pharmacy/Movements.jsx`, `src/portals/pharmacy/Adjustments.jsx` (+ `stockWord` in `P2_shared.jsx`).
- Actions: `stk_adjust({ medicineId, batchId, baseQty, reason, note, newBatch, by })` (pharmacyStock); helpers `takeFrom`, `addTo`.
- State: `movements` (live), `stk_movementHistory` (seed MV-H1…H9), `stk_adjustments` (ADJ-20, ADJ-21), `stk_perms[role].stock_adjust`, `ADJ_REASONS`.
- Prototype gaps: `addTo` with no batch puts + qty on the latest batch or invents `ADJ####` with +365-day expiry; permission is checked on the client only; movement tone map uses `Sales Return` while returns write `Sale Return`.
