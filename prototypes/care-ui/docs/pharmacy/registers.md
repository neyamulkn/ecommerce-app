# DGDA Registers — সরকারি রেজিস্টার (Dispensing · Controlled drug · Expiry/Destruction)
**Portal:** Pharmacy · **Menu:** রিপোর্ট ও বিশ্লেষণ → DGDA রেজিস্টার · **Routes:** `/pharmacy/registers` (tabs: ওষুধ দেওয়ার খাতা · নিয়ন্ত্রিত ওষুধ · মেয়াদ শেষ ও ধ্বংস) · **Who:** owner, co_owner, managers, pharmacist, inventory_manager · **Plan/add-on:** all plans · **MVP phase:** 1 (dispensing rows written at POS + dispensing & controlled views/print), 2 (expiry/destruction view + CSV)

## 1. What it does
Inspection-ready registers that the Directorate General of Drug Administration (ঔষধ প্রশাসন) inspector asks for — built automatically from sales and stock events, no hand-written খাতা. **Dispensing register:** every Rx-only or controlled line sold (date, invoice, medicine, qty/unit, patient name/phone, prescriber + reg no, Rx ref, pharmacist). **Controlled-drug register:** per controlled medicine per day: opening · received · dispensed · other out · closing. **Expiry/Destruction register:** expiry claims, supplier return challans, quarantine (বিক্রি বন্ধ) rows and destruction (ধ্বংস) entries with method and witness. All can be filtered, printed (paper layout) and exported as CSV.

### 2026-11-14 — register fixes
- Movement types: new writes use **'Sales Return'** and **'Opening'**; older 'Sale Return' / 'Opening Stock' rows are still read and labelled the same.
- Voided bills: their dispensing rows leave the book, stats, CSV, staff/leak counts; the controlled-drug ledger leaves out both their Sale and Void movements (they net to zero). A note says how many were left out.
- No demo rows: an empty book shows "এখনো কোনো এন্ট্রি নেই".
- Online orders: hand-over writes dispensing rows for Rx-only / controlled lines (patient, doctor + BMDC, Rx code; without an Rx → "অনলাইন অর্ডার — প্রেসক্রিপশন দেওয়া হয়নি", `via: 'online'`).

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Tab ওষুধ দেওয়ার খাতা | Filters: 30 days/custom/all, medicine, only controlled, search (patient, phone, prescriber, reg, Rx ref, invoice); table | Print · CSV |
| Tab নিয়ন্ত্রিত ওষুধ | Pick controlled medicine, 7/30 days → daily ledger with entries under each day | Print · CSV |
| Tab মেয়াদ শেষ ও ধ্বংস | Claims, challans, quarantine, destruction rows (value, method, witness) | Print · CSV |
| Print view | Paper layout with pharmacy name, licence no, period, signature line | Print |

## 3. User flows
1. **At the counter (automatic):** POS completes a sale with Rx/controlled lines → one register row per line is written in the same transaction (prescriber, reg no, patient from the Rx reference).
2. **Inspection:** pharmacist opens Registers → filters last 30 days → Print → signs; or exports CSV.
3. **Controlled check:** inventory manager picks Rivotril 0.5 → 30 days → compares closing with the locked shelf count; mismatch → Stock Count / adjustment.
4. **Destruction:** expired stock in বিক্রি বন্ধ → destroyed with method ("DGDA প্রতিনিধির উপস্থিতিতে পোড়ানো") and witness → appears in the destruction register (written by stock module).

## 4. Business rules
- **No-prescription rows:** Rx-only sales made with a reason instead of a prescription are written to the dispensing register with `rxRef = "প্রেসক্রিপশন ছাড়া"`, `noRx: true`, `noRxReason`, the staff name and the medicine category. Leak watch ("নজরে রাখুন") flags a person with 5+ such sales in 30 days (amber) or any antibiotic without prescription (red, always first in the list — a legal issue). The register screen shows the reason under "প্রেসক্রিপশন ছাড়া" (amber; red + "অ্যান্টিবায়োটিক" for antibiotics) and the CSV export carries it.
- A dispensing row is mandatory for every line with `medicine.rx` or `medicine.controlled`; the sale cannot complete without the prescription reference (see pos.md).
- Row fields: patient_name, patient_phone, prescriber, prescriber_reg (BMDC), rx_ref (Rx code or "Paper Rx"), rx_id (digital Rx), controlled flag, pharmacist (user who confirmed), qty + unit + base_qty, invoice.
- Rows are **append-only**: void marks `voided = true` (shown struck through, excluded from totals); returns add a return row *(proposed)*; no edit/delete.
- Controlled ledger per day (computed backwards from today's closing):
  `closing(today) = current stock of the medicine (all batches)`; `received` = positive movements of types Purchase, Goods Receive, Transfer In, Quarantine Release, Sale Return, Opening, Adjustment(+); `dispensed` = Σ register rows (base qty) + Sale movements not covered by a register row; `other` = other negative movements; `opening = closing − received + dispensed + other`; previous day's closing = this opening.
  Real build: keep a **forward ledger table** (`controlled_drug_ledger`) written at each movement, not a backwards reconstruction.
- Controlled stock is kept in a locked rack (`X-01 (Locked)`); max 30 base units per sale without special approval.
- Expiry/destruction rows come from D2 stock modules; destruction requires method (`DESTRUCTION_METHODS`) and witness.
- Registers must never show demo/sample rows in production (prototype falls back to `DEMO_DISPENSING` when empty).
- Retention: keep at least the legally required years (open question); no soft delete.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `dispensing_register_entries` | id, pharmacy_id, outlet_id, sale_id, sale_line_id, medicine_id, qty, unit, base_qty, patient_name, patient_phone, prescriber, prescriber_reg, rx_ref, rx_id, controlled, pharmacist_user_id, voided, voided_at, kind (`dispense`/`return`), at | idx (pharmacy_id, at), (medicine_id, at), (controlled); append-only. Prototype `reg_dispensing` |
| `controlled_drug_ledger` | id, pharmacy_id, outlet_id, medicine_id, date, movement_id, type (`received`/`dispensed`/`other_out`/`other_in`), base_qty, balance_after, ref | written by StockMovement listener for controlled medicines |
| `destruction_entries` | id, medicine_id, batch_no, expiry, base_qty, value, method, witness, quarantine_item_id, at | D2 (stock / expiry-claims) — `stk_destruction` |
| `expiry_claims`, `supplier_return_challans`, `quarantine_items` | see D2 docs | read-only here |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/registers/dispensing?from=&to=&medicine_id=&controlled=&q=&page=` | — | rows | `registers.view` (CLINICAL + inventory_manager) |
| GET | `/api/v1/pharmacy/registers/controlled/{medicineId}?days=` | — | daily ledger + entries | same |
| GET | `/api/v1/pharmacy/registers/expiry?from=&to=` | — | claims, challans, quarantine, destruction | same |
| GET | `/api/v1/pharmacy/registers/{kind}/export?format=csv|pdf&…` | — | file | same (audited) |
| (internal) | written by `SaleService` (`sales_recordDispensing`) and `SaleVoidService` | | | |

## 7. Backend responsibilities (not visible on screen)
- Write dispensing rows inside the sale transaction (never a later job — the register must match sales exactly).
- Void → flag rows; Return → negative row; both audited.
- Listener `StockMovementCreated` → if medicine is controlled, append `controlled_drug_ledger` row with running balance (lock per medicine).
- Nightly check job (`reports` queue): controlled ledger balance vs batch stock; mismatch → owner + pharmacist notification "নিয়ন্ত্রিত ওষুধের হিসাব মিলছে না".
- PDF export with pharmacy licence number (`profile.license`) and page numbering; CSV Latin digits.
- Audit: register export/print (who, which, period) — inspections may ask who printed.
- Privacy: patient data → only roles above; exports watermark user + time (proposed).

## 8. Integrations with other modules
- **POS** (writes rows; Rx reference), **Sales history** (void flags), **Returns**, **Stock movements / adjustments / stock count** (controlled ledger), **Expiry claims / quarantine / destruction** (D2), **Reports → নিয়ন্ত্রিত ওষুধ**, **Rx Inbox** (rx_id links), **Settings → profile** (licence).

## 9. Edge cases
- Paper Rx without reg no → POS blocks (prescriber + reg required).
- Controlled sale offline → row written at sync with the original `sold_at`.
- Medicine flagged controlled later → past sales not in controlled ledger; ledger starts from the flag date with an opening row.
- Void of a controlled sale on a later day → ledger shows `other_in` on the void day.

## 10. Open questions
- Exact DGDA register formats (columns, Bangla/English, page per medicine?) and retention period.
- Do returns of Rx/controlled items happen at all; how to record?
- Should a pharmacist (registered) be mandatory per outlet for controlled sales (user flag `is_registered_pharmacist` + reg no)?

## 11. Prototype reference
- Files: `src/portals/pharmacy/Registers.jsx` (`useDispensing`, `Dispensing`, `useControlledLedger`, `Controlled`, `ExpiryRegister`).
- Actions: `sales_recordDispensing`, `sales_voidSale` (flags `voided`) (pharmacySales.js); `stk_destroy`, `stk_quarantine`, `stk_createChallan`, `stk_createClaim` (pharmacyStock.js).
- Constants: `DEMO_DISPENSING`, `DESTRUCTION_METHODS` (pharmacyStock.js), `IN_TYPES` (Registers.jsx).
- Known prototype bugs: `IN_TYPES` contains `'Sales Return'` but returns write movement type `'Sale Return'`, and opening import writes `'Opening Stock'` while `IN_TYPES` has `'Opening'` → those receipts are not counted; `Void` (+qty) movements are counted nowhere; voided register rows are still counted as dispensed.
- Demo: `DSP-61…66` (DSP-63 Rivotril controlled, paper Rx, Dr. Kamrul Islam A-29934), `DST-3`.
