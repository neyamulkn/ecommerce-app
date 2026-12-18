# ট্রান্সফার ও আউটলেট / Transfers & Outlets
**Portal:** Pharmacy · **Menu:** স্টক → ট্রান্সফার · **Routes:** `/pharmacy/transfers` · **Who:** create = INVENTORY roles; approve = `approve_transfer` (Owner, Co-owner, GM, Branch manager, Manager, Inventory manager); dispatch = source-outlet staff; receive = destination-outlet staff · **Plan/add-on:** **Enterprise** (lower plans see `TransfersLocked`: benefits + sample + PlanCard upgrade) · **MVP phase:** 3

## 1. What it does
Moves stock between the tenant's own outlets and central warehouse (Main Outlet — Mirpur 10, Mirpur 1 Branch, Central Warehouse). A transfer goes খসড়া → অনুমোদিত → পাঠানো হয়েছে → বুঝে পেয়েছে (or বাতিল). Stock leaves the source on dispatch using FEFO (the exact batches are recorded), travels as in-transit, and enters the destination on receive with the **same batch numbers, expiry and cost**. An Outlets tab shows each outlet's SKUs, stock value and stock list.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Locked view (non-Enterprise) | benefits, sample cards, PlanCard | Upgrade |
| ChipTabs ট্রান্সফার / আউটলেট | | |
| Transfer list (filters চলমান · সব · per status) | id, from → to, 4-step progress bar, lines, picked batches "(আগে মেয়াদ আগে)", log | অনুমোদন দিন · বাতিল · পাঠান · বুঝে পেয়েছি |
| `NewTransfer` Drawer | from, to, lines (medicine, unit, qty, available at source), note | খসড়া সেভ |
| Dispatch confirm (confirmAsk) | "স্টক FEFO অনুযায়ী এখনই কমবে" | হ্যাঁ, পাঠান |
| Outlets tab | outlet cards: type, address, manager, SKUs, stock value, "স্টক দেখুন" | — |

## 3. User flows
1. Branch manager (Mirpur 1) is low on Fexo → creates TRF from warehouse → Fexo 120 × 10 Strip → draft.
2. Inventory manager approves (`approve_transfer`).
3. Warehouse store taps "পাঠান" → confirm → FEFO picks FX2312 then FX2406 → movements `transfer_out` at warehouse → status dispatched → Mirpur 1 notified "মাল আসছে".
4. Mirpur 1 counts the box → "বুঝে পেয়েছি" (accepted qty per line; short/damaged noted) → movements `transfer_in` into batches FX2312/FX2406 at Mirpur 1 with the warehouse cost → status received.

## 4. Business rules
- `from ≠ to`; both outlets of the same tenant; user must have access to the source outlet to create/dispatch and to the destination to receive.
- Lines in any pack unit → stored in base units; qty ≤ available sellable stock at source at **dispatch** time (checked under lock; never silently short).
- FEFO pick at dispatch (non-expired, non-quarantined only); expired stock is never transferred (use claims/destruction).
- In-transit stock belongs to neither outlet's sellable stock; it is visible as "পথে" on both.
- Receive copies batch no, expiry, `cost_per_base`, `mrp_per_base` from the picked source batches; WAC at destination recalculated with those costs (outlet-level WAC if WAC is per outlet — see §10).
- Received qty < dispatched → difference recorded as `transfer_loss` (reason required) and owner alerted; received > dispatched not allowed.
- Cancel allowed only in draft/approved; after dispatch, cancel = "return to source" (reverse movements).
- Approval required (`approve_transfer`) unless the creator has it and the tenant setting "self-approve" is on.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `outlets` | `id`, `pharmacy_id`, `code` (main/mirpur1/warehouse), `name`, `type` (outlet/warehouse), `address`, `manager_user_id`, `lat`, `lng` | shared with staff module |
| `stock_transfers` | `id`, `pharmacy_id`, `number` (TRF-31), `from_outlet_id`, `to_outlet_id`, `status` (draft/approved/dispatched/received/cancelled), `note`, `created_by`, `approved_by`, `approved_at`, `dispatched_by`, `dispatched_at`, `received_by`, `received_at` | index `(pharmacy_id, status)` |
| `stock_transfer_lines` | `id`, `stock_transfer_id`, `pharmacy_medicine_id`, `unit_code`, `qty`, `base_qty`, `received_base_qty`, `loss_reason` | |
| `stock_transfer_picks` | `id`, `stock_transfer_line_id`, `source_batch_id`, `batch_no`, `expiry_date`, `cost_per_base`, `mrp_per_base`, `qty_base`, `dest_batch_id` | exact FEFO picks |
| `stock_transfer_logs` | `stock_transfer_id`, `status`, `by`, `at`, `note` | timeline (prototype `log`) |
| `batches` / `stock_movements` | per outlet (`outlet_id`) | see stock.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/transfers` | `status`, `outlet_id` | `TransferResource[]` | `transfers.view` + plan enterprise |
| POST | `/api/v1/pharmacy/transfers` | `from_outlet_id`, `to_outlet_id`, `lines[{medicine_id, unit_code, qty}]`, `note` | `TransferResource` (draft) | `transfers.create` — `stk_createTransfer` |
| POST | `/api/v1/pharmacy/transfers/{id}/approve` | — | `TransferResource` | `approve_transfer` — `stk_transferStep(id,'approved')` |
| POST | `/api/v1/pharmacy/transfers/{id}/dispatch` | idempotency key | `TransferResource` + picks | source outlet access — `stk_transferStep(id,'dispatched')` |
| POST | `/api/v1/pharmacy/transfers/{id}/receive` | `lines[{line_id, received_base_qty, loss_reason?}]` | `TransferResource` | destination outlet access — `stk_transferStep(id,'received')` |
| POST | `/api/v1/pharmacy/transfers/{id}/cancel` | `reason` | `TransferResource` | creator / approver |
| GET | `/api/v1/pharmacy/outlets/stock-overview` | — | per outlet: SKUs, value, stock list | `transfers.view` |

## 7. Backend responsibilities (not visible on screen)
- `TransferService` with a state machine (`draft → approved → dispatched → received`, `draft|approved → cancelled`); illegal transitions → 422.
- Dispatch transaction: lock source batches (`FOR UPDATE`, ordered), FEFO pick via `StockLedger::outFefo(type=transfer_out)`, insert picks, status, log. Throws `InsufficientStock` with per-line shortfall.
- Receive transaction: for each pick `StockLedger::in(batch_no, expiry, cost, mrp, type=transfer_in)` at destination (reuse batch with same `(medicine, batch_no, expiry)`), WAC update, loss rows for differences.
- Plan gate: `EnsurePlan:enterprise` middleware + `StockTransferPolicy`.
- Jobs: `TransferStaleReminder` daily 09:00 — dispatched > 24 h and not received → notify destination manager + owner.
- Events: `TransferApproved` → notify source store; `TransferDispatched` → notify destination ("মাল আসছে"); `TransferReceived` (with loss) → owner alert; all → stock-level cache bust on both outlets.
- Audit: every step with user; loss with reason.

## 8. Integrations with other modules
- Stock / movements per outlet; Dashboard outlet compare; Staff (outlet assignment = who may dispatch/receive); Stock dead-stock "অন্য আউটলেটে" button; central purchase (Enterprise "Central purchase") routes GRN to the warehouse then transfers.

## 9. Edge cases
- Source stock sold between approve and dispatch → dispatch fails for that line; user edits qty or cancels.
- Partial receive then the rest arrives later → MVP: one receive; remaining loss can be reversed by owner with a correction adjustment.
- Outlet closed/deactivated with open transfers → block deactivation.
- Transfer of a controlled medicine → controlled register rows at both outlets.

## 10. Open questions
- WAC per outlet or per tenant? (prototype keeps one `med.cost`.)
- Is transfer pricing ever above cost (inter-branch margin)? Assume no.
- Self-approval rule for managers who create and approve?

## 11. Prototype reference
- Screen: `src/portals/pharmacy/Transfers.jsx` (`TransfersLocked`, `NewTransfer`); menu entry `tier: 'enterprise', lockedView: TransfersLocked` in `menu.js`.
- Actions: `stk_createTransfer({from, to, lines, note})`, `stk_transferStep(trfId, status)` (pharmacyStock).
- State: `stk_outlets`, `stk_transfers` (TRF-31 received, TRF-33 draft); each outlet's batches via `lib/outlets.js` (`workOf` / `setWork`). `stk_outletStock` is only the seed the other outlets' batches were built from.
- Real batches move (2026-11-14): dispatch checks the source outlet has enough, takes it by FEFO and saves each picked batch's number, expiry and cost in `picked`; receive puts the same batches into the destination (same number + expiry = same batch row); cancelling after dispatch puts them back (`Transfer Cancel` movement). Log text is Bangla.
- Receive button: shown to the destination outlet, the all-outlets view, or owner / co-owner; others see "…-এর কর্মী মাল গুনে বুঝে পেয়েছি দেবেন".
- Approval enforced (2026-11-14): `transferRights` — maker ≠ approver (`approve_transfer`), source sends, destination counts and receives (`ReceiveSheet`; shortage → `short` + `Lost` adjustment by the sender), owner may self-approve (setting), auto-approve below ৳X for non-controlled. Transfers appear with the 2nd outlet (menu `multi: true`), no longer locked to Enterprise; one shop sees `OneOutlet`. See cross/tenancy-multi-outlet §13.
- Gaps: WAC stays one tenant-wide value.
